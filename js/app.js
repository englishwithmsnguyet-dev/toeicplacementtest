
// Auth Configuration
const ALLOWED_CLASSES = ['TOEIC2026'];
const REQUIRED_PASSWORD = 'STUDYHARD';

// State Management
const state = {
    studentName: '',
    studentClass: '',
    isTeacher: false,
    answers: {},
    timeLeft: 120 * 60, // 120 minutes in seconds
    timerInterval: null,
    testData: null,
    isReviewMode: false,
    testMode: null, // "listening", "reading", or "full"
    tabSwitchCount: 0,
    isTestRunning: false
};

// DOM Elements
const loginScreen = document.getElementById('login-screen');
const testScreen = document.getElementById('test-screen');
const loginForm = document.getElementById('login-form');
const displayName = document.getElementById('display-name');
const timerDisplay = document.getElementById('timer');
const btnSubmit = document.getElementById('btn-submit-test');
const resultModal = document.getElementById('result-modal');

const audio = document.getElementById('main-audio');
const audioOverlay = document.getElementById('audio-overlay');

// Initialize Application
function init() {
    if (window.TEST_DATA) {
        state.testData = window.TEST_DATA;
        console.log('Test data loaded:', state.testData);
    } else {
        alert("Error loading test data. Please check data/test01.js");
    }

    // Event Listeners
    loginForm.addEventListener('submit', handleLogin);

    // Toggle show/hide password
    const btnTogglePwd = document.getElementById('btn-toggle-pwd');
    const pwdInputEl = document.getElementById('accessPassword');
    const pwdIconEl = document.getElementById('toggle-pwd-icon');
    if (btnTogglePwd && pwdInputEl) {
        btnTogglePwd.addEventListener('click', () => {
            const isPwd = pwdInputEl.type === 'password';
            pwdInputEl.type = isPwd ? 'text' : 'password';
            if (pwdIconEl) {
                pwdIconEl.className = isPwd ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye';
            }
        });
    }

    // Clear inline login error when user edits inputs
    ['fullName', 'classCode', 'accessPassword'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', () => showLoginError(''));
        }
    });
    
    btnSubmit.addEventListener('click', () => {
        if (!state.isReviewMode && confirm('Bạn có chắc chắn muốn nộp bài?')) {
            submitTest();
        }
    });

    // Audio setup
    const btnPlayAudio = document.getElementById('btn-play-audio');
    if (audio && btnPlayAudio) {
        btnPlayAudio.addEventListener('click', () => {
            audio.play().then(() => {
                btnPlayAudio.style.backgroundColor = '#10b981';
                btnPlayAudio.innerText = '🔊 Đang phát Audio...';
                btnPlayAudio.style.pointerEvents = 'none'; // Disable clicking again
            }).catch(e => {
                console.error("Audio playback failed:", e);
                alert("Không thể phát Audio. Vui lòng kiểm tra lại file âm thanh.");
            });
        });
        
        audio.addEventListener('ended', () => {
            btnPlayAudio.style.display = 'none';
            audioOverlay.classList.remove('hidden');
        });
    }

    // Dismiss tab switch warning modal
    const btnDismissWarning = document.getElementById('btn-dismiss-tab-warning');
    if (btnDismissWarning) {
        btnDismissWarning.addEventListener('click', () => {
            const warningModal = document.getElementById('tab-warning-modal');
            if (warningModal) warningModal.classList.remove('active');
        });
    }

    // Tab visibility change detection (anti-cheating)
    document.addEventListener('visibilitychange', () => {
        if (!state.isTestRunning || state.isReviewMode || state.isTeacher) return;

        if (document.hidden) {
            state.tabSwitchCount++;
            updateTabBadge();
            const timeRemaining = formatTimeRemaining(state.timeLeft);
            sendToGoogleForm(getReportingIdentity(), `CẢNH BÁO: Rời tab làm bài lần thứ ${state.tabSwitchCount} (Thời gian còn: ${timeRemaining})`);
            document.title = `⚠️ CẢNH BÁO: RỜI TAB LẦN ${state.tabSwitchCount}! - TOEIC TEST`;
        } else {
            document.title = 'TOEIC PLACEMENT TEST';
            if (state.tabSwitchCount > 0) {
                showTabWarningModal();
            }
        }
    });
}

function showLoginError(msg) {
    const errEl = document.getElementById('login-error');
    if (!errEl) return;
    if (!msg) {
        errEl.style.display = 'none';
        errEl.textContent = '';
    } else {
        errEl.textContent = msg;
        errEl.style.display = 'block';
    }
}

function isTeacherLogin(name, cls) {
    const n = String(name || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd');
    const c = String(cls || '').trim().toUpperCase();
    return c === 'GV' || c === 'PTMN' || n === 'ptmn' || n === 'gv' || n === 'co nguyet' || n === 'miss nguyet';
}

function getReportingIdentity() {
    return state.studentClass ? `${state.studentName} - Lớp ${state.studentClass}` : state.studentName;
}

function handleLogin(e) {
    e.preventDefault();
    showLoginError('');

    const fullNameEl = document.getElementById('fullName');
    const classCodeEl = document.getElementById('classCode');
    const passEl = document.getElementById('accessPassword');

    const nameInput = (fullNameEl ? fullNameEl.value : '').replace(/\s+/g, ' ').trim();
    const classInput = (classCodeEl ? classCodeEl.value : '').replace(/\s+/g, '').trim().toUpperCase();
    const passInput = (passEl ? passEl.value : '').trim();

    if (!nameInput || nameInput.length < 2) {
        showLoginError('⚠️ Vui lòng nhập đầy đủ Họ và tên học viên.');
        if (fullNameEl) fullNameEl.focus();
        return;
    }

    const teacherMode = isTeacherLogin(nameInput, classInput);

    if (!teacherMode) {
        if (!classInput) {
            showLoginError('⚠️ Vui lòng nhập Mã lớp học của bạn.');
            if (classCodeEl) classCodeEl.focus();
            return;
        }
        if (!ALLOWED_CLASSES.includes(classInput)) {
            showLoginError(`⚠️ Mã lớp "${classInput}" không hợp lệ! Vui lòng kiểm tra và nhập đúng mã lớp được Miss Nguyệt cấp.`);
            if (classCodeEl) classCodeEl.focus();
            return;
        }
        if (!passInput) {
            showLoginError('⚠️ Vui lòng nhập Mật khẩu truy cập.');
            if (passEl) passEl.focus();
            return;
        }
        if (passInput.toUpperCase() !== REQUIRED_PASSWORD) {
            showLoginError('⚠️ Mật khẩu truy cập chưa chính xác! Vui lòng nhập lại.');
            if (passEl) {
                passEl.value = '';
                passEl.focus();
            }
            return;
        }
    }

    state.isTeacher = teacherMode;
    state.studentName = teacherMode ? 'Cô Nguyệt (PTMN)' : nameInput;
    state.studentClass = teacherMode ? 'GV' : classInput;

    try {
        sessionStorage.setItem('toeic_placement_name', state.studentName);
        sessionStorage.setItem('toeic_placement_class', state.studentClass);
    } catch (_) {}

    displayName.textContent = `${state.studentName} (${state.studentClass})`;
    loginScreen.classList.remove('active');
    testScreen.classList.add('active');

    // Ghi nhận giờ đăng nhập (bỏ qua tài khoản giáo viên)
    if (!state.isTeacher) {
        sendToGoogleForm(getReportingIdentity(), 'Bắt đầu truy cập');
    }
}


window.startTest = function(mode) {
    state.testMode = mode;
    state.tabSwitchCount = 0;
    state.isTestRunning = true;
    updateTabBadge();
    
    document.getElementById('home-section').classList.remove('active');
    document.getElementById('pdf-section').classList.add('active');
    document.querySelector('.split-right').style.display = 'flex'; // Hiển thị phiếu trả lời
    document.getElementById('header-timer').style.display = 'block'; // Hiển thị đồng hồ
    document.getElementById('header-submit').style.display = 'block'; // Hiển thị nút nộp bài
    
    // Hide tabs if not full test
    const tabs = document.querySelector('.test-tabs');
    if (mode === 'full') {
        tabs.style.display = 'flex';
        state.timeLeft = 120 * 60;
    } else if (mode === 'listening') {
        tabs.style.display = 'none';
        state.timeLeft = 45 * 60;
    } else if (mode === 'reading') {
        tabs.style.display = 'none';
        state.timeLeft = 75 * 60;
    }
    
    renderBubbleSheet(mode);
    startTimer();
    
    // Audio is no longer auto-played here. User must click the button.
};
function startTimer() {
    state.timerInterval = setInterval(() => {
        state.timeLeft--;
        
        if (state.timeLeft <= 0) {
            clearInterval(state.timerInterval);
            timerDisplay.textContent = "00:00:00";
            alert("Đã hết thời gian làm bài. Hệ thống sẽ tự động nộp bài.");
            submitTest();
            return;
        }

        const hours = Math.floor(state.timeLeft / 3600);
        const minutes = Math.floor((state.timeLeft % 3600) / 60);
        const seconds = state.timeLeft % 60;

        timerDisplay.textContent = 
            `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
            
        if (state.timeLeft <= 300) { // 5 minutes warning
            timerDisplay.classList.add('warning');
        }
    }, 1000);
}


function renderBubbleSheet(mode) {
    const container = document.getElementById('bubble-sheet');
    if (!state.testData || !state.testData.questions) return;
    
    let html = '';
    
    const parts = [
        {name: "Part 1 (Nghe)", start: 1, end: 6, type: "listening"},
        {name: "Part 2 (Nghe)", start: 7, end: 31, options: ['A','B','C'], type: "listening"},
        {name: "Part 3 (Nghe)", start: 32, end: 70, type: "listening"},
        {name: "Part 4 (Nghe)", start: 71, end: 100, type: "listening"},
        {name: "Part 5 (Đọc)", start: 101, end: 130, type: "reading"},
        {name: "Part 6 (Đọc)", start: 131, end: 146, type: "reading"},
        {name: "Part 7 (Đọc)", start: 147, end: 200, type: "reading"}
    ];
    
    parts.forEach(part => {
        // If mode is specific, only render that mode's parts
        if (mode !== 'full' && part.type !== mode) return;
        
        html += `<div class="bubble-group ${part.type}-group">
                    <div class="bubble-group-title">${part.name}</div>`;
                    
        for (let i = part.start; i <= part.end; i++) {
            const opts = part.options || ['A','B','C','D'];
            html += `<div class="bubble-row">
                        <div class="bubble-qnum">${i}.</div>
                        <div class="bubble-options">`;
            opts.forEach(opt => {
                const isSelected = state.answers[i] === opt;
                html += `<div class="bubble-circle ${isSelected ? 'selected' : ''}" 
                              id="bubble-${i}-${opt}"
                              onclick="selectBubble(${i}, '${opt}')">${opt}</div>`;
            });
            html += `   </div>
                     </div>`;
        }
        html += `</div>`;
    });
    
    container.innerHTML = html;
    
    // Set initial section
    if (mode === 'full' || mode === 'listening') {
        switchSection('listening');
    } else {
        switchSection('reading');
    }
}
window.switchSection = function(type) {
    // 1. Update Tabs
    document.getElementById('tab-listening').classList.remove('active');
    document.getElementById('tab-reading').classList.remove('active');
    document.getElementById(`tab-${type}`).classList.add('active');
    
    // 2. Update PDF Object (recreate to force browser reload after display:none)
    // Use setTimeout to ensure the DOM has applied display: flex before injecting <object>
    setTimeout(() => {
        const pdfContainer = document.getElementById('pdf-viewer-container');
        if (pdfContainer) {
            pdfContainer.innerHTML = `
                <object id="pdf-object" data="data/pdf/${type}_test_01.pdf#toolbar=0&navpanes=0&scrollbar=1" type="application/pdf" width="100%" height="100%">
                    <p>Trình duyệt của bạn không hỗ trợ xem PDF trực tiếp. <a href="data/pdf/${type}_test_01.pdf">Tải xuống PDF</a>.</p>
                </object>
            `;
        }
    }, 50);

    // 3. Show/Hide Bubble Groups
    const lGroups = document.querySelectorAll('.listening-group');
    const rGroups = document.querySelectorAll('.reading-group');
    const audioPanel = document.getElementById('audio-container');
    
    if (type === 'listening') {
        lGroups.forEach(g => g.classList.remove('hidden'));
        rGroups.forEach(g => g.classList.add('hidden'));
        if (audioPanel) audioPanel.style.display = 'block';
    } else {
        lGroups.forEach(g => g.classList.add('hidden'));
        rGroups.forEach(g => g.classList.remove('hidden'));
        if (audioPanel) audioPanel.style.display = 'none';
    }
};

window.selectBubble = function(qId, option) {
    if (state.isReviewMode) return; 
    state.answers[qId] = option;
    
    const opts = ['A','B','C','D'];
    opts.forEach(opt => {
        const el = document.getElementById(`bubble-${qId}-${opt}`);
        if (el) {
            if (opt === option) el.classList.add('selected');
            else el.classList.remove('selected');
        }
    });
    
    const answered = Object.keys(state.answers).length;
    const totalQ = state.testMode === "full" ? 200 : 100;
    btnSubmit.innerText = `Nộp Bài (${answered}/${totalQ})`;
};

function submitTest() {
    state.isTestRunning = false;
    clearInterval(state.timerInterval);
    
    // Close tab warning modal if open
    const warningModal = document.getElementById('tab-warning-modal');
    if (warningModal) warningModal.classList.remove('active');
    
    const results = calculateScore();
    
    // Ghi nhận giờ thoát và nộp bài kèm số lần rời tab
    const scoreStr = `L: ${results.listeningScore}, R: ${results.readingScore}, T: ${results.totalScore}`;
    const tabStr = state.tabSwitchCount > 0 ? ` - Rời tab: ${state.tabSwitchCount} lần` : ` - Rời tab: 0 lần`;
    if (!state.isTeacher) {
        sendToGoogleForm(getReportingIdentity(), `Nộp bài thi (${state.testMode}) - Điểm: ${scoreStr}${tabStr}`);
    }
    
    showResults(results);
}

// Google Form Tracking
function sendToGoogleForm(name, actionStr) {
    const formUrl = "https://docs.google.com/forms/u/0/d/e/1FAIpQLSfXI3rXcFfqeFEVAARVM2mphJchll9KEcN4CiFTFzHhZQUmPw/formResponse";
    const formData = new FormData();
    const timeStr = new Date().toLocaleTimeString('vi-VN');
    formData.append("entry.388968236", `${name} - ${actionStr} [${timeStr}]`);
    
    fetch(formUrl, {
        method: "POST",
        mode: "no-cors",
        body: formData
    }).catch(e => console.error("Lỗi gửi dữ liệu Google Form:", e));
}



// Initialize the app
init();


function calculateScore() {
    let listeningCorrect = 0;
    let readingCorrect = 0;
    const questions = state.testData.questions;

    questions.forEach(q => {
        // Only count if answer exists
        if (state.answers[q.id] && state.answers[q.id] === q.answer) {
            if (q.id <= 100) listeningCorrect++;
            else readingCorrect++;
        }
    });

    const lScore = state.testMode === 'reading' ? 0 : convertListeningScore(listeningCorrect);
    const rScore = state.testMode === 'listening' ? 0 : convertReadingScore(readingCorrect);
    
    return {
        listeningCorrect, readingCorrect,
        listeningScore: lScore, readingScore: rScore,
        totalScore: lScore + rScore
    };
}

function convertListeningScore(correct) {
    if (correct <= 6) return 5;
    if (correct >= 93) return 495;
    return Math.floor(correct * 495 / 100 / 5) * 5; // Simplified conversion
}

function convertReadingScore(correct) {
    if (correct <= 9) return 5;
    if (correct >= 97) return 495;
    return Math.floor(correct * 495 / 100 / 5) * 5; // Simplified conversion
}

function showResults(results) {
    document.getElementById('res-student-name').textContent = state.studentClass
        ? `${state.studentName} (${state.studentClass})`
        : state.studentName;
    
    const lBox = document.getElementById('res-l-correct').parentElement.parentElement;
    const rBox = document.getElementById('res-r-correct').parentElement.parentElement;
    const totalBox = document.getElementById('res-total').parentElement;
    
    if (state.testMode === 'listening') {
        lBox.style.display = 'block';
        rBox.style.display = 'none';
        totalBox.style.display = 'none';
    } else if (state.testMode === 'reading') {
        lBox.style.display = 'none';
        rBox.style.display = 'block';
        totalBox.style.display = 'none';
    } else {
        lBox.style.display = 'block';
        rBox.style.display = 'block';
        totalBox.style.display = 'block';
    }

    document.getElementById('res-l-correct').textContent = `${results.listeningCorrect}/100`;
    document.getElementById('res-l-score').textContent = results.listeningScore;
    document.getElementById('res-r-correct').textContent = `${results.readingCorrect}/100`;
    document.getElementById('res-r-score').textContent = results.readingScore;
    document.getElementById('res-total').textContent = results.totalScore;
    
    // Display tab switch count in results
    const tabSwitchesEl = document.getElementById('res-tab-switches');
    const tabCountEl = document.getElementById('res-tab-count');
    if (tabSwitchesEl && tabCountEl) {
        if (state.tabSwitchCount > 0) {
            tabCountEl.textContent = state.tabSwitchCount;
            tabSwitchesEl.style.display = 'block';
        } else {
            tabSwitchesEl.style.display = 'none';
        }
    }

    resultModal.classList.add('active');
}
document.getElementById('btn-review-test').addEventListener('click', reviewTest);
document.getElementById('btn-restart').addEventListener('click', () => location.reload()); // Thi lại thì tải lại trang là hợp lý để reset triệt để
document.getElementById('btn-go-home').addEventListener('click', goHome);

function goHome() {
    // 1. Hide Result Modal & Warning Modal
    resultModal.classList.remove('active');
    const warningModal = document.getElementById('tab-warning-modal');
    if (warningModal) warningModal.classList.remove('active');
    
    // 2. Reset State
    state.answers = {};
    state.isReviewMode = false;
    state.testMode = null;
    state.isTestRunning = false;
    state.tabSwitchCount = 0;
    updateTabBadge();
    document.title = 'TOEIC PLACEMENT TEST';
    clearInterval(state.timerInterval);
    
    // 3. Reset Audio
    if (audio) {
        audio.pause();
        audio.currentTime = 0;
        audio.load();
        const btnPlayAudio = document.getElementById('btn-play-audio');
        if (btnPlayAudio) {
            btnPlayAudio.style.display = 'inline-block';
            btnPlayAudio.style.backgroundColor = '#3b82f6';
            btnPlayAudio.innerText = '▶ BẤM ĐỂ NGHE AUDIO';
            btnPlayAudio.style.pointerEvents = 'auto';
        }
        audioOverlay.classList.add('hidden');
    }
    
    // 4. Reset UI visibility
    document.querySelector('.split-right').style.display = 'none';
    document.getElementById('header-timer').style.display = 'none';
    document.getElementById('header-submit').style.display = 'none';
    document.getElementById('pdf-section').classList.remove('active');
    document.getElementById('home-section').classList.add('active');
    
    // Clear the PDF container to ensure it unloads properly
    const pdfContainer = document.getElementById('pdf-viewer-container');
    if (pdfContainer) pdfContainer.innerHTML = '';
    
    // 5. Reset Bubble Sheet text
    btnSubmit.innerText = 'Nộp Bài';
    btnSubmit.style.display = 'block';
}

// Tab Switch Anti-Cheat Helpers
function updateTabBadge() {
    const badge = document.getElementById('tab-warning-badge');
    const countEl = document.getElementById('tab-badge-count');
    if (badge && countEl) {
        if (state.tabSwitchCount > 0) {
            countEl.textContent = state.tabSwitchCount;
            badge.style.display = 'inline-flex';
        } else {
            badge.style.display = 'none';
        }
    }
}

function showTabWarningModal() {
    const warningModal = document.getElementById('tab-warning-modal');
    const modalCount = document.getElementById('tab-modal-count');
    const modalSubtext = document.getElementById('tab-modal-subtext');
    if (warningModal && modalCount) {
        modalCount.textContent = state.tabSwitchCount;
        if (modalSubtext) {
            if (state.tabSwitchCount >= 3) {
                modalSubtext.innerHTML = `<span style="color: #ef4444; font-weight: bold;">⚠️ BẠN ĐÃ VI PHẠM RỜI TAB ${state.tabSwitchCount} LẦN!</span><br>Toàn bộ số lần chuyển tab đã được lưu và gửi kèm bài nộp về giáo viên để đánh giá tính hợp lệ của bài thi.`;
            } else {
                modalSubtext.innerHTML = `Hành vi chuyển tab đã được tự động ghi lại vào hệ thống báo cáo. Vui lòng tập trung và không rời màn hình khi đang làm bài.`;
            }
        }
        warningModal.classList.add('active');
        playWarningSound();
    }
}

function playWarningSound() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(520, ctx.currentTime);
            osc.frequency.setValueAtTime(390, ctx.currentTime + 0.12);
            gain.gain.setValueAtTime(0.2, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.35);
        }
    } catch(e) {}
}

function formatTimeRemaining(totalSec) {
    if (totalSec <= 0) return "00:00:00";
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function reviewTest() {
    state.isReviewMode = true;
    resultModal.classList.remove('active');
    btnSubmit.style.display = 'none';
    
    const questions = state.testData.questions;
    questions.forEach(q => {
        const userAns = state.answers[q.id];
        const correctAns = q.answer;
        
        const opts = ['A','B','C','D'];
        opts.forEach(opt => {
            const el = document.getElementById(`bubble-${q.id}-${opt}`);
            if (el) {
                if (opt === correctAns) {
                    el.style.backgroundColor = '#10b981'; // Green
                    el.style.color = '#fff';
                    el.style.borderColor = '#10b981';
                } else if (opt === userAns && userAns !== correctAns) {
                    el.style.backgroundColor = '#ef4444'; // Red
                    el.style.color = '#fff';
                    el.style.borderColor = '#ef4444';
                }
            }
        });
    });
}

