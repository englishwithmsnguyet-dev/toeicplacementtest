
// Auth Configuration
const ALLOWED_CLASSES = ['TOEIC2026'];
const REQUIRED_PASSWORD = 'STUDYHARD';

// Auto-Save Exam Draft Configuration (Per-Student Local + Cloud Backup)
const EXAM_DRAFTS_MAP_KEY = 'toeic_exam_drafts_v2';
const EXAM_DRAFT_LEGACY_KEY = 'toeic_exam_draft_v1';
const EXAM_DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 giờ
const CLOUD_DRAFT_ENDPOINT = 'https://script.google.com/macros/s/AKfycbyV8efK2p2EuHl24OVW3njDJfAl12OOsArvvxgXVX0du1aM1_EbmtkUrkac9d9uZLmL/exec';
const CLOUD_TEACHER_KEY = 'PTMN_VSTEP_2026';
const CLOUD_DRAFT_SKILL_TYPE = 'TOEIC - BẢN NHÁP TỰ LƯU';
let pendingResumeDraft = null;
let lastCloudDraftSig = '';
let lastCloudDraftSentAt = 0;
let lastCloudDraftAnsCount = 0;
let teacherCloudDraftsCache = [];
let teacherSubmittedCache = [];
let teacherViewerTab = 'submitted';
let teacherViewerDays = 30;
let teacherViewerSearch = '';

// Available Tests Configuration
const TEST_CONFIGS = {
    test01: {
        id: 'test01',
        shortName: 'TEST 01',
        title: 'ETS 2026 - TEST 01 (IIG CBT)',
        description: 'Giao diện Thi Máy CBT chuẩn IIG cho bộ ETS 2026 (Test 01): tự đồng bộ Audio với từng câu hỏi Listening, chia đôi màn hình Part 6–7, cắm cờ câu phân vân, kèm Transcript song ngữ và Giải thích chi tiết 200 câu.',
        hasDetailedReview: true,
        listeningPdf: 'data/pdf/listening_test_01.pdf?v=20261209_v4',
        readingPdf: 'data/pdf/reading_test_01.pdf?v=20261209_v4',
        audioSrc: 'media/LISTENING TEST 01.mp3',
        fallbackAudioSrc: 'Audio/Final%20Thay%20Dinh%20Van%20LISTENING%20ETS%202026%20.mp3'
    },
    test02: {
        id: 'test02',
        shortName: 'TEST 02',
        title: 'ETS 2026 - TEST 02 (IIG CBT)',
        description: 'Giao diện Thi Máy CBT chuẩn IIG cho bộ ETS 2026 (Test 02): tự đồng bộ Audio với từng câu hỏi Listening, chia đôi màn hình Part 6–7, cắm cờ câu phân vân, kèm Transcript song ngữ và Giải thích chi tiết 200 câu.',
        hasDetailedReview: true,
        listeningPdf: 'data/pdf/listening_test_02.pdf',
        readingPdf: 'data/pdf/reading_test_02.pdf',
        audioSrc: 'media/LISTENING TEST 02.mp3?v=20261209_v3',
        fallbackAudioSrc: null
    },
    test03: {
        id: 'test03',
        shortName: 'TEST 03',
        title: 'ETS 2026 - TEST 03 (IIG CBT)',
        description: 'Giao diện Thi Máy CBT chuẩn IIG cho bộ ETS 2026 (Test 03): tự đồng bộ Audio với từng câu hỏi Listening, chia đôi màn hình Part 6–7, cắm cờ câu phân vân, kèm Transcript song ngữ và Giải thích chi tiết 200 câu.',
        hasDetailedReview: true,
        listeningPdf: 'data/pdf/listening_test_03.pdf',
        readingPdf: 'data/pdf/reading_test_03.pdf',
        audioSrc: 'media/LISTENING TEST 03.mp3',
        fallbackAudioSrc: null
    },
    test04: {
        id: 'test04',
        shortName: 'TEST 04',
        title: 'ETS 2026 - TEST 04 (IIG CBT)',
        description: 'Giao diện Thi Máy CBT chuẩn IIG cho bộ ETS 2026 (Test 04): tự đồng bộ Audio với từng câu hỏi Listening, chia đôi màn hình Part 6–7, cắm cờ câu phân vân, kèm Transcript song ngữ và Giải thích chi tiết 200 câu.',
        hasDetailedReview: true,
        listeningPdf: 'data/pdf/listening_test_04.pdf',
        readingPdf: 'data/pdf/reading_test_04.pdf',
        audioSrc: 'media/LISTENING TEST 04.mp3',
        fallbackAudioSrc: null
    }
};

// State Management
const state = {
    studentName: '',
    studentClass: '',
    isTeacher: false,
    answers: {},
    timeLeft: 120 * 60, // 120 minutes in seconds
    timerInterval: null,
    selectedTestId: 'test01',
    testData: null,
    isReviewMode: false,
    testMode: null, // "listening", "reading", or "full"
    tabSwitchCount: 0,
    isTestRunning: false,
    currentReviewQId: null,
    reviewFilter: 'all',
    inspectingStudent: null
};

function getCurrentTestConfig() {
    return TEST_CONFIGS[state.selectedTestId] || TEST_CONFIGS.test01;
}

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
    window.TESTS = window.TESTS || {};
    if (window.TEST_DATA && !window.TESTS.test01) {
        window.TESTS.test01 = window.TEST_DATA;
    }

    if (window.TESTS[state.selectedTestId]) {
        selectTest(state.selectedTestId);
        console.log('Available tests loaded:', Object.keys(window.TESTS));
    } else {
        alert("Error loading test data. Please check data/test01.js and data/test02.js");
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

    // Clear inline login error & show teacher password-bypass hint when PTMN + GV is entered
    function syncTeacherPasswordHint() {
        const nm = (document.getElementById('fullName')?.value || '').trim();
        const cl = (document.getElementById('classCode')?.value || '').trim();
        const pw = document.getElementById('accessPassword');
        if (!pw) return;
        if (isTeacherLogin(nm, cl)) {
            pw.required = false;
            pw.placeholder = 'Tài khoản Giáo viên — không cần mật khẩu ✨';
        } else {
            pw.required = true;
            pw.placeholder = 'Nhập mật khẩu truy cập...';
        }
    }
    ['fullName', 'classCode', 'accessPassword'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', () => {
                showLoginError('');
                syncTeacherPasswordHint();
            });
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

    // Review Mode Controls
    const btnRevPrev = document.getElementById('btn-rev-prev');
    const btnRevNext = document.getElementById('btn-rev-next');
    const btnRevExpand = document.getElementById('btn-rev-expand');
    const btnRevClose = document.getElementById('btn-rev-close');
    const btnShowResultsAgain = document.getElementById('btn-show-results-again');
    const btnReviewHome = document.getElementById('btn-review-home');

    if (btnRevPrev) btnRevPrev.addEventListener('click', () => navigateReview(-1));
    if (btnRevNext) btnRevNext.addEventListener('click', () => navigateReview(1));
    if (btnRevExpand) {
        btnRevExpand.addEventListener('click', () => {
            const panel = document.getElementById('review-detail-panel');
            if (!panel) return;
            const expanded = panel.classList.toggle('expanded');
            btnRevExpand.textContent = expanded ? '⤡ Thu gọn' : '⤢ Mở rộng';
        });
    }
    if (btnRevClose) {
        btnRevClose.addEventListener('click', () => {
            const panel = document.getElementById('review-detail-panel');
            if (panel) panel.classList.add('hidden');
        });
    }
    if (btnShowResultsAgain) {
        btnShowResultsAgain.addEventListener('click', () => {
            resultModal.classList.add('active');
        });
    }
    if (btnReviewHome) {
        btnReviewHome.addEventListener('click', goHome);
    }

    // Initialize Light/Dark Theme Toggle (Bật Đèn / Tắt Đèn)
    initThemeToggle();

    // Check for any auto-saved exam draft to pre-fill login & notify student
    checkLoginDraftNotice();

    // Wire Resume Draft Modal buttons
    const btnResumeNow = document.getElementById('btn-resume-draft-now');
    const btnSubmitDraft = document.getElementById('btn-resume-draft-submit');
    const btnDiscardDraft = document.getElementById('btn-resume-draft-discard');
    if (btnResumeNow) btnResumeNow.addEventListener('click', resumeSavedDraft);
    if (btnSubmitDraft) btnSubmitDraft.addEventListener('click', submitSavedDraftNow);
    if (btnDiscardDraft) btnDiscardDraft.addEventListener('click', discardSavedDraft);

    // Protect active test against accidental F5 / tab close & flush final auto-save (local + cloud beacon)
    window.addEventListener('beforeunload', (e) => {
        if (state.isTestRunning && !state.isReviewMode) {
            saveExamDraft();
            syncDraftToCloud(true, true);
            e.preventDefault();
            e.returnValue = '';
        }
    });
    window.addEventListener('pagehide', () => {
        if (state.isTestRunning && !state.isReviewMode) {
            saveExamDraft();
            syncDraftToCloud(true, true);
        }
    });

    // Tab visibility change detection (anti-cheating)
    document.addEventListener('visibilitychange', () => {
        if (!state.isTestRunning || state.isReviewMode) return;
        if (document.hidden) {
            saveExamDraft();
            syncDraftToCloud(true, true);
        }
        if (state.isTeacher) return;

        if (document.hidden) {
            state.tabSwitchCount++;
            updateTabBadge();
            saveExamDraft();
            const timeRemaining = formatTimeRemaining(state.timeLeft);
            const cfg = getCurrentTestConfig();
            sendToGoogleForm(getReportingIdentity(), `[${cfg.shortName}] CẢNH BÁO: Rời tab làm bài lần thứ ${state.tabSwitchCount} (Thời gian còn: ${timeRemaining})`);
            document.title = `⚠️ CẢNH BÁO: RỜI TAB LẦN ${state.tabSwitchCount}! - PHÒNG THI THỬ TOEIC`;
        } else {
            document.title = 'PHÒNG THI THỬ TOEIC - Miss Nguyet';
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
    const n = String(name || '').trim().toUpperCase();
    const c = String(cls || '').trim().toUpperCase();
    return n === 'PTMN' && c === 'GV';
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

    // Show Teacher Cloud Draft Rescue button ONLY for Miss Nguyet (PTMN / GV)
    const btnTeacherDrafts = document.getElementById('btn-teacher-cloud-drafts');
    if (btnTeacherDrafts) {
        btnTeacherDrafts.style.display = state.isTeacher ? 'inline-flex' : 'none';
    }

    // Ghi nhận giờ đăng nhập (bỏ qua tài khoản giáo viên)
    if (!state.isTeacher) {
        sendToGoogleForm(getReportingIdentity(), 'Bắt đầu truy cập');
    }

    // Kiểm tra bản nháp bài thi tự động lưu theo đúng Họ tên + Mã lớp (hoặc link khôi phục từ giáo viên)
    const draft = loadExamDraftForCurrentUser();
    if (draft) {
        openResumeDraftModal(draft);
    }
}


// Sidebar Navigation & Lobby Management
window.toggleAppSidebar = function(forceOpen) {
    const shell = document.querySelector('.app-shell');
    const backdrop = document.getElementById('sidebar-backdrop');
    const isMobile = window.innerWidth <= 960;
    if (!shell) return;

    if (isMobile) {
        const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : !shell.classList.contains('sidebar-mobile-open');
        shell.classList.toggle('sidebar-mobile-open', shouldOpen);
        if (backdrop) backdrop.classList.toggle('active', shouldOpen);
    } else {
        const shouldCollapse = typeof forceOpen === 'boolean' ? !forceOpen : !shell.classList.contains('sidebar-collapsed');
        shell.classList.toggle('sidebar-collapsed', shouldCollapse);
    }
};

function setSidebarActive(navKey) {
    document.querySelectorAll('.sidebar-nav-item').forEach(btn => btn.classList.remove('active'));
    const activeBtn = document.getElementById(`nav-${navKey}`);
    if (activeBtn) activeBtn.classList.add('active');
}

function renderTestLobby(testId) {
    const cfg = TEST_CONFIGS[testId] || TEST_CONFIGS.test01;
    const titleEl = document.getElementById('lobby-title');
    const subEl = document.getElementById('lobby-subtitle');
    const descEl = document.getElementById('lobby-desc');
    const badgeEl = document.getElementById('lobby-feature-badge');

    if (titleEl) titleEl.textContent = `🐾 ${cfg.shortName}`;
    if (subEl) subEl.textContent = cfg.title;
    if (descEl) descEl.textContent = cfg.description || '';
    if (badgeEl) {
        const isCbt = !!(window.CBT && window.CBT.canUse(testId));
        if (isCbt) {
            badgeEl.textContent = '🖥️ Thi Máy CBT chuẩn IIG • Giải chi tiết 200 câu';
            badgeEl.style.display = 'inline-flex';
        } else if (cfg.hasDetailedReview) {
            badgeEl.textContent = '✨ Giải chi tiết 200 câu & Transcript';
            badgeEl.style.display = 'inline-flex';
        } else {
            badgeEl.style.display = 'none';
        }
    }
}

function resetActiveTestSession() {
    if (window.CBT) window.CBT.stop();
    resultModal.classList.remove('active');
    const warningModal = document.getElementById('tab-warning-modal');
    if (warningModal) warningModal.classList.remove('active');

    state.answers = {};
    state.isReviewMode = false;
    state.testMode = null;
    state.isTestRunning = false;
    state.tabSwitchCount = 0;
    state.currentReviewQId = null;
    state.reviewFilter = 'all';
    state.inspectingStudent = null;
    updateTabBadge();
    document.title = 'PHÒNG THI THỬ TOEIC - Miss Nguyet';
    clearInterval(state.timerInterval);

    if (audio) {
        audio.pause();
        audio.currentTime = 0;
        audio.controls = false;
        audio.load();
        const btnPlayAudio = document.getElementById('btn-play-audio');
        if (btnPlayAudio) {
            btnPlayAudio.style.display = 'inline-block';
            btnPlayAudio.style.backgroundColor = '#3b82f6';
            btnPlayAudio.innerText = '▶ BẤM ĐỂ NGHE AUDIO';
            btnPlayAudio.style.pointerEvents = 'auto';
        }
        if (audioOverlay) audioOverlay.classList.add('hidden');
    }
    const audioNotice = document.querySelector('.audio-notice');
    if (audioNotice) {
        audioNotice.textContent = 'BẤM VÀO ĐỂ NGHE. LƯU Ý CHỈ NGHE 1 LẦN DUY NHẤT.';
        audioNotice.style.color = '#ef4444';
    }

    const testBadge = document.getElementById('active-test-badge');
    if (testBadge) testBadge.style.display = 'none';
    const reviewHeaderActions = document.getElementById('review-header-actions');
    if (reviewHeaderActions) reviewHeaderActions.style.display = 'none';
    const reviewFilterBar = document.getElementById('review-filter-bar');
    if (reviewFilterBar) reviewFilterBar.classList.add('hidden');
    const reviewPanel = document.getElementById('review-detail-panel');
    if (reviewPanel) {
        reviewPanel.classList.add('hidden');
        reviewPanel.classList.remove('expanded');
    }
    timerDisplay.classList.remove('warning');

    document.querySelector('.split-right').style.display = 'none';
    document.getElementById('header-timer').style.display = 'none';
    document.getElementById('header-submit').style.display = 'none';
    document.getElementById('pdf-section').classList.remove('active');

    const pdfContainer = document.getElementById('pdf-viewer-container');
    if (pdfContainer) pdfContainer.innerHTML = '';

    btnSubmit.innerText = 'Nộp Bài';
    btnSubmit.style.display = 'block';
}

window.navigateSidebar = function(target) {
    // Confirm before abandoning an active timed test
    if (state.isTestRunning && !state.isReviewMode) {
        const ok = confirm('Bạn đang trong thời gian làm bài thi. Bạn có chắc muốn thoát bài hiện tại để chuyển mục không?');
        if (!ok) return;
        clearExamDraft();
    }

    resetActiveTestSession();

    const homeSec = document.getElementById('home-section');
    const lobbySec = document.getElementById('test-lobby-section');

    if (target === 'home') {
        setSidebarActive('home');
        if (lobbySec) lobbySec.classList.remove('active');
        if (homeSec) homeSec.classList.add('active');
    } else if (TEST_CONFIGS[target]) {
        selectTest(target);
        setSidebarActive(target);
        renderTestLobby(target);
        if (homeSec) homeSec.classList.remove('active');
        if (lobbySec) lobbySec.classList.add('active');
    }

    // On mobile, close drawer after navigation; on desktop, ensure sidebar is visible
    const shell = document.querySelector('.app-shell');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (window.innerWidth <= 960) {
        if (shell) shell.classList.remove('sidebar-mobile-open');
        if (backdrop) backdrop.classList.remove('active');
    } else {
        if (shell) shell.classList.remove('sidebar-collapsed');
    }
};

window.selectTest = function(testId) {
    if (!TEST_CONFIGS[testId] || !window.TESTS || !window.TESTS[testId]) {
        console.error('Test not found:', testId);
        return;
    }
    state.selectedTestId = testId;
    state.testData = window.TESTS[testId];
    const cfg = getCurrentTestConfig();

    // Update selector cards UI
    document.querySelectorAll('.test-select-card').forEach(card => {
        card.classList.remove('active');
    });
    const activeCard = document.getElementById(`select-test-${testId}`);
    if (activeCard) activeCard.classList.add('active');

    // Sync audio element source for selected test
    if (audio) {
        audio.pause();
        audio.currentTime = 0;
        let sourcesHtml = `<source src="${cfg.audioSrc}" type="audio/mpeg">`;
        if (cfg.fallbackAudioSrc) {
            sourcesHtml += `<source src="${cfg.fallbackAudioSrc}" type="audio/mpeg">`;
        }
        audio.innerHTML = sourcesHtml;
        audio.load();
    }
};

window.startTest = function(mode) {
    const cfg = getCurrentTestConfig();
    if (!state.testData && window.TESTS && window.TESTS[state.selectedTestId]) {
        state.testData = window.TESTS[state.selectedTestId];
    }

    state.testMode = mode;
    state.answers = {};
    state.isReviewMode = false;
    state.tabSwitchCount = 0;
    state.isTestRunning = true;
    clearInterval(state.timerInterval);
    updateTabBadge();

    // Show active test badge in header
    const testBadge = document.getElementById('active-test-badge');
    const testBadgeName = document.getElementById('active-test-name');
    if (testBadge && testBadgeName) {
        testBadgeName.textContent = cfg.shortName;
        testBadge.style.display = 'inline-flex';
    }

    // Reset audio button for fresh attempt
    if (audio) {
        audio.pause();
        audio.currentTime = 0;
        audio.controls = false;
        audio.load();
        const btnPlayAudio = document.getElementById('btn-play-audio');
        if (btnPlayAudio) {
            btnPlayAudio.style.display = 'inline-block';
            btnPlayAudio.style.backgroundColor = '#3b82f6';
            btnPlayAudio.innerText = '▶ BẤM ĐỂ NGHE AUDIO';
            btnPlayAudio.style.pointerEvents = 'auto';
        }
        if (audioOverlay) audioOverlay.classList.add('hidden');
    }
    const reviewHeaderActions = document.getElementById('review-header-actions');
    if (reviewHeaderActions) reviewHeaderActions.style.display = 'none';
    const reviewFilterBar = document.getElementById('review-filter-bar');
    if (reviewFilterBar) reviewFilterBar.classList.add('hidden');
    const reviewPanel = document.getElementById('review-detail-panel');
    if (reviewPanel) {
        reviewPanel.classList.add('hidden');
        reviewPanel.classList.remove('expanded');
    }
    const audioNotice = document.querySelector('.audio-notice');
    if (audioNotice) {
        audioNotice.textContent = 'BẤM VÀO ĐỂ NGHE. LƯU Ý CHỈ NGHE 1 LẦN DUY NHẤT.';
        audioNotice.style.color = '#ef4444';
    }
    
    // Auto-collapse left sidebar during test to maximize test workspace
    const shell = document.querySelector('.app-shell');
    if (shell) {
        shell.classList.add('sidebar-collapsed');
        shell.classList.remove('sidebar-mobile-open');
    }
    const backdrop = document.getElementById('sidebar-backdrop');
    if (backdrop) backdrop.classList.remove('active');

    // Delegate to IIG Computer-Based Test (CBT) engine if available for this test
    if (window.CBT && window.CBT.canUse(state.selectedTestId)) {
        document.getElementById('header-timer').style.display = 'block';
        document.getElementById('header-submit').style.display = 'block';
        btnSubmit.innerText = 'Nộp Bài';
        btnSubmit.style.display = 'block';
        window.CBT.start(state.selectedTestId, mode);
        return;
    }

    document.getElementById('home-section').classList.remove('active');
    const lobbySec = document.getElementById('test-lobby-section');
    if (lobbySec) lobbySec.classList.remove('active');
    document.getElementById('pdf-section').classList.add('active');
    document.querySelector('.split-right').style.display = 'flex'; // Hiển thị phiếu trả lời
    document.getElementById('header-timer').style.display = 'block'; // Hiển thị đồng hồ
    document.getElementById('header-submit').style.display = 'block'; // Hiển thị nút nộp bài
    btnSubmit.innerText = 'Nộp Bài';
    btnSubmit.style.display = 'block';
    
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

    timerDisplay.classList.remove('warning');
    timerDisplay.textContent = formatTimeRemaining(state.timeLeft);
    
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
        if (state.timeLeft % 5 === 0) {
            saveExamDraft();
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
            html += `<div class="bubble-row" id="bubble-row-${i}" onclick="handleBubbleRowClick(${i})">
                        <div class="bubble-qnum">${i}.</div>
                        <div class="bubble-options">`;
            opts.forEach(opt => {
                const isSelected = state.answers[i] === opt;
                html += `<div class="bubble-circle ${isSelected ? 'selected' : ''}" 
                              id="bubble-${i}-${opt}"
                              onclick="selectBubble(${i}, '${opt}')">${opt}</div>`;
            });
            html += `   </div>
                        <span class="rev-row-icon" id="rev-icon-${i}"></span>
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
    const cfg = getCurrentTestConfig();
    const pdfPath = type === 'listening' ? cfg.listeningPdf : cfg.readingPdf;
    setTimeout(() => {
        const pdfContainer = document.getElementById('pdf-viewer-container');
        if (pdfContainer) {
            pdfContainer.innerHTML = `
                <object id="pdf-object" data="${pdfPath}#toolbar=0&navpanes=0&scrollbar=1" type="application/pdf" width="100%" height="100%">
                    <p>Trình duyệt của bạn không hỗ trợ xem PDF trực tiếp. <a href="${pdfPath}">Tải xuống PDF</a>.</p>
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
    saveExamDraft();
};

function submitTest() {
    state.isTestRunning = false;
    clearInterval(state.timerInterval);
    clearExamDraft();
    if (audio && !audio.paused) {
        audio.pause();
    }
    
    // Close tab warning modal if open
    const warningModal = document.getElementById('tab-warning-modal');
    if (warningModal) warningModal.classList.remove('active');
    
    const results = calculateScore();
    
    // Ghi nhận giờ thoát và nộp bài kèm đề thi & số lần rời tab
    const cfg = getCurrentTestConfig();
    const scoreStr = `L: ${results.listeningScore}, R: ${results.readingScore}, T: ${results.totalScore}`;
    const tabStr = state.tabSwitchCount > 0 ? ` - Rời tab: ${state.tabSwitchCount} lần` : ` - Rời tab: 0 lần`;
    if (!state.isTeacher) {
        sendToGoogleForm(getReportingIdentity(), `[${cfg.shortName}] Nộp bài thi (${state.testMode}) - Điểm: ${scoreStr}${tabStr}`);
        if (window.VstepAccessTracker) {
            const modeLabel = state.testMode === 'listening' ? 'Chỉ Nghe' : (state.testMode === 'reading' ? 'Chỉ Đọc' : 'Full Test');
            const resLabel = state.testMode === 'listening'
                ? `Nghe: ${results.listeningScore}/495 (${results.listeningCorrect}/100 câu)`
                : (state.testMode === 'reading'
                    ? `Đọc: ${results.readingScore}/495 (${results.readingCorrect}/100 câu)`
                    : `Tổng: ${results.totalScore}/990 (L: ${results.listeningScore} • R: ${results.readingScore})`);
            const diag = analyzeTestDiagnosis(results);
            const weakPartSummary = diag.weakParts.length
                ? `• Điểm yếu theo Part: ${diag.weakParts.map(p => `${p.shortName} (${p.correct}/${p.total} - ${p.pct}%)`).join(', ')}`
                : '• Điểm yếu theo Part: Không có Part nào dưới 70%';
            const weakSkillSummary = diag.weakSkills.length
                ? `• Kỹ năng cần khắc phục: ${diag.weakSkills.slice(0, 3).map(s => `${s.label} (${s.wrongCount} câu)`).join('; ')}`
                : null;
            const compactSub = encodeDraftCompact({
                studentName: state.studentName,
                studentClass: state.studentClass,
                testId: state.selectedTestId,
                testMode: state.testMode,
                answers: state.answers,
                timeLeft: state.timeLeft,
                tabSwitchCount: state.tabSwitchCount || 0,
                savedAt: Date.now(),
                cbt: null
            });
            const detailLines = [
                `Bài thi: ${cfg.shortName} (${cfg.title}) – Hình thức: ${modeLabel}`,
                state.testMode !== 'reading' ? `• Listening: ${results.listeningCorrect}/100 câu → ${results.listeningScore}/495 điểm` : null,
                state.testMode !== 'listening' ? `• Reading: ${results.readingCorrect}/100 câu → ${results.readingScore}/495 điểm` : null,
                state.testMode === 'full' ? `• Tổng điểm quy đổi TOEIC: ${results.totalScore}/990 (${diag.cefr.label})` : null,
                weakPartSummary,
                weakSkillSummary,
                `• Số lần rời tab: ${state.tabSwitchCount || 0} lần`,
                `[TOEIC_SUBMISSION_V2]${JSON.stringify(compactSub)}[/TOEIC_SUBMISSION_V2]`
            ].filter(Boolean).join('\n');
            try {
                window.VstepAccessTracker.setContent(`${cfg.shortName} (${modeLabel})`);
                window.VstepAccessTracker.setResult(resLabel);
                window.VstepAccessTracker.submitWork({
                    skillType: 'PHÒNG THI THỬ TOEIC',
                    topic: `${cfg.shortName} (${modeLabel})`,
                    result: resLabel,
                    workText: detailLines
                });
                window.VstepAccessTracker.flush();
            } catch (_) {}
        }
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

function getCefrLevel(score, mode) {
    const equiv = mode === 'full' ? score : score * 2;
    if (equiv >= 905) return { code: 'C1', label: 'Xuất sắc (C1)', cls: 'lvl-c1', desc: 'Làm chủ tốt tiếng Anh học thuật & thương mại quốc tế.' };
    if (equiv >= 785) return { code: 'B2', label: 'Giỏi (B2)', cls: 'lvl-b2', desc: 'Sử dụng tiếng Anh thành thạo trong môi trường làm việc quốc tế.' };
    if (equiv >= 605) return { code: 'B1+', label: 'Khá (B1+ / B2-)', cls: 'lvl-b1p', desc: 'Nắm vững hội thoại & tài liệu văn phòng; chỉ cần tối ưu tốc độ & câu suy luận.' };
    if (equiv >= 405) return { code: 'B1', label: 'Trung cấp (B1)', cls: 'lvl-b1', desc: 'Đạt nền tảng chuẩn đầu ra phổ biến; cần tăng vốn từ & độ chính xác ở Part 3–7.' };
    if (equiv >= 255) return { code: 'A2', label: 'Sơ cấp (A2)', cls: 'lvl-a2', desc: 'Hiểu câu ngắn quen thuộc; cần củng cố phản xạ nghe Part 1–2 và ngữ pháp nền Part 5.' };
    return { code: 'A1', label: 'Nền tảng (A1)', cls: 'lvl-a1', desc: 'Cần xây lại nền tảng từ vựng cơ bản, phát âm và cấu trúc câu đơn giản.' };
}

function analyzeTestDiagnosis(results) {
    const mode = state.testMode || 'full';
    const questions = (state.testData && state.testData.questions) || [];

    const partDefs = [
        { part: 1, shortName: 'Part 1', name: 'Part 1 • Mô tả tranh', section: 'listening', total: 6,
          weakTip: 'Dễ bị bẫy từ đồng âm, hành động không xuất hiện trong tranh hoặc nhầm cấu trúc bị động (is being + V3 vs. has been + V3).' },
        { part: 2, shortName: 'Part 2', name: 'Part 2 • Hỏi & Đáp', section: 'listening', total: 25,
          weakTip: 'Chưa bắt nhanh từ để hỏi (Who/When/Where/Why/How) và dễ bị đánh lừa bởi câu trả lời gián tiếp hoặc từ lặp âm.' },
        { part: 3, shortName: 'Part 3', name: 'Part 3 • Hội thoại', section: 'listening', total: 39,
          weakTip: 'Chưa đọc kịp câu hỏi trước khi băng chạy hoặc chưa quen cách diễn đạt đồng nghĩa (paraphrase) giữa hội thoại và đáp án.' },
        { part: 4, shortName: 'Part 4', name: 'Part 4 • Bài nói ngắn', section: 'listening', total: 30,
          weakTip: 'Dễ mất dấu thông tin giữa bài độc thoại dài; cần luyện nắm từ khóa bối cảnh ở 2 câu đầu và bắt ý chính theo trình tự câu hỏi.' },
        { part: 5, shortName: 'Part 5', name: 'Part 5 • Hoàn thành câu', section: 'reading', total: 30,
          weakTip: 'Hổng kiến thức ngữ pháp trọng tâm (từ loại, thì, giới từ, liên từ) hoặc thiếu vốn từ vựng thương mại / cụm từ cố định.' },
        { part: 6, shortName: 'Part 6', name: 'Part 6 • Điền đoạn văn', section: 'reading', total: 16,
          weakTip: 'Chưa đọc liên kết câu trước – câu sau để chọn đúng từ nối, đại từ thay thế và câu điền cả câu (sentence insertion).' },
        { part: 7, shortName: 'Part 7', name: 'Part 7 • Đọc hiểu', section: 'reading', total: 54,
          weakTip: 'Tốc độ đọc quét (skimming/scanning) và kỹ năng đối chiếu thông tin chéo giữa 2–3 văn bản còn chậm, dễ hết giờ ở cuối đề.' }
    ];

    const activeParts = partDefs.filter(p => mode === 'full' || p.section === mode);
    const partMap = {};
    activeParts.forEach(p => {
        partMap[p.part] = { ...p, correct: 0, wrong: 0, skipped: 0, wrongIds: [], skippedIds: [] };
    });

    const skillBuckets = {
        lc_p2_indirect: { label: 'Nghe phản xạ & Câu trả lời gián tiếp (Part 2)', section: 'listening', total: 0, wrongIds: [], advice: 'Luyện nghe chép chính tả 10–15 câu Part 2/ngày và ôn nhóm câu trả lời gián tiếp ("I haven\'t decided yet", "Ask Mr. X...").' },
        lc_graphic:     { label: 'Nghe kết hợp Hình ảnh / Biểu đồ (Part 3–4)', section: 'listening', total: 0, wrongIds: [], advice: 'Tận dụng 3 giây trước khi nghe để đọc tiêu đề bảng/cột và đối chiếu thông tin nghe được với cột còn lại trên hình.' },
        lc_implied:     { label: 'Câu hỏi Hàm ý / Ý định người nói (Part 3–4)', section: 'listening', total: 0, wrongIds: [], advice: 'Nghe kỹ ngữ cảnh 1–2 câu ngay trước và sau câu trích dẫn trong ngoặc kép để hiểu mục đích thực sự của người nói.' },
        rc_grammar:     { label: 'Ngữ pháp nền tảng (Từ loại, Thì, Giới từ, Liên từ)', section: 'reading', total: 0, wrongIds: [], advice: 'Hệ thống lại quy tắc nhận diện hậu tố từ loại (N/V/Adj/Adv), cụm giới từ phổ biến và mệnh đề quan hệ trong Part 5.' },
        rc_vocab:       { label: 'Từ vựng ngữ cảnh & Collocation (Part 5–6)', section: 'reading', total: 0, wrongIds: [], advice: 'Học từ vựng theo cụm (verb + noun, adj + noun) từ chính các câu làm sai ở chế độ Xem lại thay vì học từ đơn lẻ.' },
        rc_p6_sentence: { label: 'Câu điền cả câu vào đoạn văn (Part 6)', section: 'reading', total: 0, wrongIds: [], advice: 'Chú ý đại từ chỉ định (this, they, such...) và từ nối ở cả câu liền trước lẫn câu liền sau chỗ trống.' },
        rc_p7_single:   { label: 'Đọc hiểu Đoạn đơn & Câu suy luận/NOT (Part 7)', section: 'reading', total: 0, wrongIds: [], advice: 'Đọc câu hỏi trước để khoanh vùng từ khóa, đặc biệt cẩn thận với câu hỏi phủ định NOT và paraphrase.' },
        rc_p7_multi:    { label: 'Đọc hiểu Đoạn Kép & Ba — đối chiếu chéo (Q176–200)', section: 'reading', total: 0, wrongIds: [], advice: 'Khi gặp 2–3 văn bản (email + hóa đơn/lịch trình), chú ý các chi tiết liên kết như ngày tháng, tên người, mã đơn hàng, giá tiền.' }
    };

    let totalQuestions = 0, totalCorrect = 0, totalWrong = 0, totalSkipped = 0;

    questions.forEach(q => {
        if (mode === 'listening' && q.id > 100) return;
        if (mode === 'reading' && q.id <= 100) return;
        const pStat = partMap[q.part];
        if (!pStat) return;

        totalQuestions++;
        const userAns = state.answers[q.id];
        const isCorrect = !!(userAns && userAns === q.answer);
        const isSkipped = !userAns;

        if (isCorrect) {
            pStat.correct++;
            totalCorrect++;
        } else if (isSkipped) {
            pStat.skipped++;
            pStat.skippedIds.push(q.id);
            totalSkipped++;
        } else {
            pStat.wrong++;
            pStat.wrongIds.push(q.id);
            totalWrong++;
        }

        const expText = (q.explanation || '').toLowerCase();
        const qText = (q.questionText || '').toLowerCase();
        const bucketsHit = [];

        if (q.part === 2) bucketsHit.push('lc_p2_indirect');
        if ((q.part === 3 || q.part === 4) && (/look at the graphic/.test(qText) || /kết hợp hình ảnh/.test(expText))) {
            bucketsHit.push('lc_graphic');
        }
        if ((q.part === 3 || q.part === 4) && (/mean when|imply when/.test(qText) || /hàm ý|ý định/.test(expText))) {
            bucketsHit.push('lc_implied');
        }
        if (q.part === 5 || q.part === 6) {
            const firstOpt = (q.options && q.options[0]) ? String(q.options[0]) : '';
            if (q.part === 6 && firstOpt.trim().split(/\s+/).length >= 6) {
                bucketsHit.push('rc_p6_sentence');
            } else if (/từ vựng|nghĩa|collocation|vocabulary/.test(expText.slice(0, 220)) && !/ngữ pháp|từ loại|thì |giới từ|liên từ|đại từ/.test(expText.slice(0, 140))) {
                bucketsHit.push('rc_vocab');
            } else {
                bucketsHit.push('rc_grammar');
            }
        }
        if (q.part === 7) {
            if (q.id >= 176) bucketsHit.push('rc_p7_multi');
            else bucketsHit.push('rc_p7_single');
        }

        bucketsHit.forEach(key => {
            skillBuckets[key].total++;
            if (!isCorrect) skillBuckets[key].wrongIds.push(q.id);
        });
    });

    const partStats = activeParts.map(p => {
        const s = partMap[p.part];
        const pct = s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0;
        const status = pct >= 80 ? 'good' : pct >= 65 ? 'ok' : pct >= 50 ? 'warn' : 'weak';
        const statusLabel = pct >= 80 ? 'Tốt' : pct >= 65 ? 'Khá' : pct >= 50 ? 'Cần củng cố' : 'Điểm yếu';
        return { ...s, pct, status, statusLabel };
    });

    const strongParts = partStats.filter(p => p.pct >= 75).sort((a, b) => b.pct - a.pct);
    const weakParts = partStats.filter(p => p.pct < 70).sort((a, b) => a.pct - b.pct);

    const weakSkills = Object.values(skillBuckets)
        .filter(b => b.total > 0 && b.wrongIds.length > 0 && (b.wrongIds.length / b.total) >= 0.3)
        .map(b => ({
            ...b,
            wrongCount: b.wrongIds.length,
            errPct: Math.round((b.wrongIds.length / b.total) * 100)
        }))
        .sort((a, b) => b.wrongCount - a.wrongCount || b.errPct - a.errPct)
        .slice(0, 4);

    const actions = [];
    if (totalSkipped >= 5) {
        actions.push(`⏱️ <strong>Quản lý thời gian:</strong> Bạn bỏ trống <strong>${totalSkipped} câu</strong> chưa kịp làm. Trong thi TOEIC không trừ điểm câu sai — hãy phân bổ Part 5 tối đa 10 phút, Part 6 tối đa 8 phút để dành ít nhất 55 phút cho Part 7, và luôn tô kín phiếu trước khi hết giờ.`);
    }
    if (mode === 'full') {
        const diff = results.listeningScore - results.readingScore;
        if (diff >= 60) {
            actions.push(`⚖️ <strong>Lệch kỹ năng (Đọc yếu hơn Nghe ${diff} điểm):</strong> Cần tập trung tăng tốc đọc hiểu và nắm chắc ngữ pháp Part 5–6 để kéo tổng điểm tăng nhanh nhất.`);
        } else if (diff <= -60) {
            actions.push(`⚖️ <strong>Lệch kỹ năng (Nghe yếu hơn Đọc ${Math.abs(diff)} điểm):</strong> Nền đọc hiểu của bạn tốt hơn nghe — hãy dành 20–30 phút/ngày nghe lại Transcript song ngữ ở chế độ <em>Xem Lại Bài Thi</em> và luyện nhại (Shadowing).`);
        }
    }
    weakParts.slice(0, 2).forEach(p => {
        actions.push(`🎯 <strong>Ưu tiên cải thiện ${p.shortName} (${p.correct}/${p.total} – ${p.pct}%):</strong> ${p.weakTip}`);
    });
    if (actions.length < 3) {
        actions.push(`📖 <strong>Bước tiếp theo ngay bây giờ:</strong> Bấm <em>Xem Lại Bài Thi &amp; Giải Chi Tiết</em>, lọc riêng các câu <strong>❌ Sai</strong> để nghe lại Audio từng câu, ghi chú từ vựng mới và rút kinh nghiệm các bẫy vừa mắc.`);
    }

    const baseScore = mode === 'listening' ? results.listeningScore : (mode === 'reading' ? results.readingScore : results.totalScore);
    const cefr = getCefrLevel(baseScore, mode);

    return {
        mode, totalQuestions, totalCorrect, totalWrong, totalSkipped,
        partStats, strongParts, weakParts, weakSkills, actions, cefr
    };
}

function renderDiagnosisHtml(diag) {
    const partRowsHtml = diag.partStats.map(p => `
        <div class="diag-part-row">
            <div class="diag-part-info">
                <span class="diag-part-name">${escapeHtml(p.name)}</span>
                <span class="diag-part-nums">
                    <strong>${p.correct}/${p.total}</strong> (${p.pct}%)
                    ${p.skipped > 0 ? `<em class="diag-skip-tag">• bỏ ${p.skipped}</em>` : ''}
                </span>
            </div>
            <div class="diag-bar-wrap">
                <div class="diag-bar-track">
                    <div class="diag-bar-fill status-${p.status}" style="width: ${p.pct}%"></div>
                </div>
                <span class="diag-status-pill status-${p.status}">${p.statusLabel}</span>
            </div>
        </div>
    `).join('');

    const strongHtml = diag.strongParts.length
        ? diag.strongParts.map(p => `<span class="diag-chip chip-good">✓ ${p.shortName} (${p.pct}%)</span>`).join('')
        : `<span class="diag-empty-note">Chưa có Part nào đạt từ 75% trở lên — hãy bắt đầu củng cố từ Part dễ lấy điểm nhất (Part 1, 2, 5).</span>`;

    const weakPartsHtml = diag.weakParts.length
        ? diag.weakParts.slice(0, 3).map(p => `
            <div class="diag-weak-item">
                <div class="diag-weak-head">
                    <span class="diag-chip chip-weak">⚠️ ${p.name}</span>
                    <strong class="diag-weak-score">${p.correct}/${p.total} câu đúng (${p.pct}%)</strong>
                </div>
                <p class="diag-weak-tip">${p.weakTip}</p>
            </div>
        `).join('')
        : `<div class="diag-all-good">🎉 Xuất sắc! Bạn đạt từ 70% trở lên ở tất cả các Part — hãy tập trung rà lại các câu sai lẻ để tiến tới mốc 900+!</div>`;

    const skillRadarHtml = diag.weakSkills.length
        ? diag.weakSkills.map(s => {
            const sampleIds = s.wrongIds.slice(0, 8).map(id => `#${id}`).join(', ') + (s.wrongIds.length > 8 ? ` (+${s.wrongIds.length - 8} câu)` : '');
            return `
                <div class="diag-skill-card">
                    <div class="diag-skill-top">
                        <span class="diag-skill-name">🔍 ${escapeHtml(s.label)}</span>
                        <span class="diag-skill-err">Sai/bỏ ${s.wrongCount}/${s.total} câu (${s.errPct}%)</span>
                    </div>
                    <div class="diag-skill-advice">${escapeHtml(s.advice)}</div>
                    <div class="diag-skill-qids">Các câu cần xem lại: <strong>${sampleIds}</strong></div>
                </div>
            `;
        }).join('')
        : `<div class="diag-all-good">✨ Các nhóm kỹ năng của bạn rất đồng đều, không có mảng kiến thức nào bị sai quá 30%!</div>`;

    const actionsHtml = diag.actions.map(a => `<li>${a}</li>`).join('');

    return `
        <div class="diag-summary-strip">
            <div class="diag-sum-item"><span>✅ Làm đúng</span><strong style="color:#059669;">${diag.totalCorrect}/${diag.totalQuestions}</strong></div>
            <div class="diag-sum-item"><span>❌ Làm sai</span><strong style="color:#dc2626;">${diag.totalWrong}</strong></div>
            <div class="diag-sum-item"><span>⬜ Bỏ trống</span><strong style="color:#d97706;">${diag.totalSkipped}</strong></div>
            <div class="diag-sum-item"><span>🎯 Tỷ lệ đúng</span><strong style="color:#4361ee;">${Math.round((diag.totalCorrect / Math.max(1, diag.totalQuestions)) * 100)}%</strong></div>
        </div>

        <div class="diag-section">
            <div class="diag-sec-title">📈 Phân tích chi tiết theo từng Part</div>
            <div class="diag-parts-list">${partRowsHtml}</div>
        </div>

        <div class="diag-section diag-section-diagnosis">
            <div class="diag-sec-title">🩺 Chẩn đoán Điểm Mạnh &amp; Điểm Yếu của học viên</div>
            <div class="diag-strength-row">
                <span class="diag-sub-label">💪 Điểm mạnh:</span>
                <div class="diag-chips-wrap">${strongHtml}</div>
            </div>
            <div class="diag-weak-block">
                <div class="diag-sub-label" style="margin-bottom:8px;">🚨 Các Part yếu trọng tâm cần khắc phục:</div>
                ${weakPartsHtml}
            </div>
            <div class="diag-skills-block">
                <div class="diag-sub-label" style="margin-bottom:8px;">🧠 Phân tích lỗ hổng kiến thức &amp; kỹ năng hay sai nhất:</div>
                <div class="diag-skills-grid">${skillRadarHtml}</div>
            </div>
        </div>

        <div class="diag-section diag-section-plan">
            <div class="diag-sec-title">🎯 Lộ trình khắc phục khuyến nghị ngay sau bài thi</div>
            <ul class="diag-action-list">${actionsHtml}</ul>
        </div>
    `;
}

function showResults(results) {
    const cfg = getCurrentTestConfig();
    const whoName = state.inspectingStudent ? state.inspectingStudent.name : state.studentName;
    const whoClass = state.inspectingStudent ? state.inspectingStudent.cls : state.studentClass;
    document.getElementById('res-student-name').textContent = whoClass
        ? `${whoName} (${whoClass})`
        : whoName;
    const resTestName = document.getElementById('res-test-name');
    if (resTestName) resTestName.textContent = `${cfg.shortName} (${cfg.title})`;
    const resDate = document.getElementById('res-date');
    if (resDate) resDate.textContent = new Date().toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
    
    const lBox = document.getElementById('res-l-correct').closest('.score-box');
    const rBox = document.getElementById('res-r-correct').closest('.score-box');
    const totalBox = document.getElementById('res-total').closest('.score-box');
    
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
    document.getElementById('res-total').textContent = `${results.totalScore}/990`;

    const diag = analyzeTestDiagnosis(results);
    const cefrBadge = document.getElementById('res-cefr-badge');
    if (cefrBadge) {
        cefrBadge.textContent = `🏅 ${diag.cefr.label}`;
        cefrBadge.className = `res-cefr-badge ${diag.cefr.cls}`;
        cefrBadge.title = diag.cefr.desc;
    }
    const diagContainer = document.getElementById('res-diagnosis-container');
    if (diagContainer) {
        diagContainer.innerHTML = renderDiagnosisHtml(diag);
    }
    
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

    const scrollWrap = document.getElementById('result-report-printable');
    if (scrollWrap) scrollWrap.scrollTop = 0;
    resultModal.classList.add('active');
}
document.getElementById('btn-review-test').addEventListener('click', reviewTest);
document.getElementById('btn-restart').addEventListener('click', () => {
    clearExamDraft();
    location.reload();
});
document.getElementById('btn-go-home').addEventListener('click', goHome);

// ==========================================================================
// AUTO-SAVE & RESUME EXAM DRAFT (TÁCH RIÊNG THEO TÊN + SAO LƯU LÊN MÂY)
// ==========================================================================
function normalizeIdentityText(s) {
    return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function getStudentDraftKey(name, cls, isTeacher) {
    if (isTeacher) return 'teacher__gv';
    return `${normalizeIdentityText(name)}__${normalizeIdentityText(cls)}`;
}

function simpleDraftHash(str) {
    let h = 5381;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
        h = ((h << 5) + h) + s.charCodeAt(i);
        h = h & 0x7fffffff;
    }
    return h.toString(36);
}

function readDraftsMap() {
    let map = {};
    try {
        const raw = localStorage.getItem(EXAM_DRAFTS_MAP_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') map = parsed;
        }
        // Migrate any v1 legacy single draft cleanly
        const legacyRaw = localStorage.getItem(EXAM_DRAFT_LEGACY_KEY);
        if (legacyRaw) {
            const leg = JSON.parse(legacyRaw);
            if (leg && leg.testId && leg.savedAt && (Date.now() - leg.savedAt) <= EXAM_DRAFT_MAX_AGE_MS) {
                const k = getStudentDraftKey(leg.studentName, leg.studentClass, leg.isTeacher);
                if (!map[k] || (leg.savedAt > (map[k].savedAt || 0))) map[k] = leg;
            }
            localStorage.removeItem(EXAM_DRAFT_LEGACY_KEY);
        }
    } catch (_) {}

    // Prune expired drafts (>24h)
    const now = Date.now();
    let changed = false;
    Object.keys(map).forEach(k => {
        const d = map[k];
        if (!d || !d.testId || !TEST_CONFIGS[d.testId] || !d.savedAt || (now - d.savedAt) > EXAM_DRAFT_MAX_AGE_MS) {
            delete map[k];
            changed = true;
        }
    });
    if (changed) {
        try { localStorage.setItem(EXAM_DRAFTS_MAP_KEY, JSON.stringify(map)); } catch (_) {}
    }
    return map;
}

function writeDraftsMap(map) {
    try {
        localStorage.setItem(EXAM_DRAFTS_MAP_KEY, JSON.stringify(map));
    } catch (e) {
        console.warn('Save drafts map failed:', e);
    }
}

function encodeDraftCompact(draft) {
    // Compact answer string: "1:D,2:A,..." so cloud workText stays clean & readable
    const ansEntries = Object.keys(draft.answers || {})
        .map(Number).filter(n => !isNaN(n)).sort((a, b) => a - b)
        .map(k => `${k}:${draft.answers[k]}`);
    return {
        v: 2,
        n: draft.studentName,
        c: draft.studentClass,
        t: draft.testId,
        m: draft.testMode,
        tl: Math.max(0, Math.round(draft.timeLeft || 0)),
        ts: draft.savedAt || Date.now(),
        tb: draft.tabSwitchCount || 0,
        a: ansEntries.join(','),
        cbt: draft.cbt ? {
            p: draft.cbt.phase,
            i: draft.cbt.screenIdx,
            f: Object.keys(draft.cbt.flags || {}).join(','),
            at: Math.round(draft.cbt.audioTime || 0)
        } : null
    };
}

function decodeDraftCompact(obj) {
    if (!obj || !obj.t || !TEST_CONFIGS[obj.t]) return null;
    const answers = {};
    if (obj.a) {
        String(obj.a).split(',').forEach(pair => {
            const [k, v] = pair.split(':');
            if (k && v) answers[Number(k)] = v;
        });
    }
    const flags = {};
    if (obj.cbt && obj.cbt.f) {
        String(obj.cbt.f).split(',').forEach(k => {
            if (k) flags[Number(k)] = true;
        });
    }
    return {
        version: 2,
        studentName: obj.n || '',
        studentClass: obj.c || '',
        isTeacher: false,
        testId: obj.t,
        testMode: obj.m || 'full',
        answers,
        timeLeft: Number(obj.tl) || 600,
        tabSwitchCount: Number(obj.tb) || 0,
        savedAt: Number(obj.ts) || Date.now(),
        cbt: obj.cbt ? {
            phase: obj.cbt.p || 'reading',
            screenIdx: Number(obj.cbt.i) || 0,
            flags,
            audioTime: Number(obj.cbt.at) || 0
        } : null
    };
}

function buildCurrentDraftObject() {
    return {
        version: 2,
        studentName: state.studentName,
        studentClass: state.studentClass,
        isTeacher: !!state.isTeacher,
        testId: state.selectedTestId,
        testMode: state.testMode,
        answers: { ...state.answers },
        timeLeft: state.timeLeft,
        tabSwitchCount: state.tabSwitchCount || 0,
        savedAt: Date.now(),
        cbt: (window.CBT && window.CBT.getSnapshot) ? window.CBT.getSnapshot() : null
    };
}

function syncDraftToCloud(force, useBeacon) {
    if (!state.isTestRunning || state.isReviewMode || state.isTeacher || !state.testMode) return;
    if (!state.studentName) return;

    const draft = buildCurrentDraftObject();
    const ansCount = Object.keys(draft.answers).length;
    if (ansCount === 0 && !force) return;

    const compact = encodeDraftCompact(draft);
    const sig = `${compact.t}|${compact.m}|${compact.a}|${compact.cbt ? compact.cbt.p + ':' + compact.cbt.i : ''}`;
    const now = Date.now();
    const deltaAns = Math.abs(ansCount - lastCloudDraftAnsCount);
    const elapsedMs = now - lastCloudDraftSentAt;

    // Throttle cloud sync to avoid spamming sheet: send every 10 new answers, every 60s if changed, or when forced (unload/hide)
    if (!force) {
        if (sig === lastCloudDraftSig) return;
        if (deltaAns < 10 && elapsedMs < 60000) return;
    } else if (sig === lastCloudDraftSig && elapsedMs < 10000) {
        return;
    }

    lastCloudDraftSig = sig;
    lastCloudDraftSentAt = now;
    lastCloudDraftAnsCount = ansCount;

    const cfg = getCurrentTestConfig();
    const modeLabel = draft.testMode === 'listening' ? 'Chỉ Nghe' : (draft.testMode === 'reading' ? 'Chỉ Đọc' : 'Full Test');
    const totalQ = draft.testMode === 'full' ? 200 : 100;
    const phaseLabel = draft.cbt && draft.cbt.phase === 'reading' ? 'Reading' : (draft.cbt && draft.cbt.phase === 'listening' ? 'Listening' : 'Đang thi');
    const dateKey = new Date().toISOString().slice(0, 10);
    const studentKey = getStudentDraftKey(draft.studentName, draft.studentClass, false);
    const subId = `toeic_draft_${simpleDraftHash(studentKey + '|' + draft.testId + '|' + draft.testMode + '|' + dateKey)}`;

    const readableLines = [
        `[BẢN NHÁP TỰ ĐỘNG LƯU] ${cfg.shortName} (${modeLabel}) • Giai đoạn: ${phaseLabel}`,
        `• Tiến độ: ${ansCount}/${totalQ} câu đã chọn • Thời gian còn: ${formatTimeRemaining(draft.timeLeft)}`,
        `• Thời điểm lưu: ${new Date(draft.savedAt).toLocaleString('vi-VN')}`,
        `[TOEIC_DRAFT_V2]${JSON.stringify(compact)}[/TOEIC_DRAFT_V2]`
    ].join('\n');

    const payload = {
        action: 'submission',
        submissionId: subId,
        studentName: draft.studentName,
        classCode: draft.studentClass || 'Chưa rõ',
        siteId: 'toeicplacementtest',
        siteName: 'PHÒNG THI THỬ TOEIC',
        skillType: CLOUD_DRAFT_SKILL_TYPE,
        topic: `${cfg.shortName} (${modeLabel})`,
        result: `Đang làm: ${ansCount}/${totalQ} câu • Còn ${formatTimeRemaining(draft.timeLeft)} (${phaseLabel})`,
        workText: readableLines,
        audioBase64: '',
        audioMime: '',
        audioLabel: ''
    };

    const body = JSON.stringify(payload);
    try {
        if (useBeacon && navigator.sendBeacon && body.length < 60000) {
            const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
            navigator.sendBeacon(CLOUD_DRAFT_ENDPOINT, blob);
        } else {
            fetch(CLOUD_DRAFT_ENDPOINT, {
                method: 'POST',
                mode: 'no-cors',
                keepalive: body.length < 60000,
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body
            }).catch(() => {});
        }
        const pill = document.getElementById('cbt-autosave-pill');
        if (pill) {
            const hhmm = new Date(draft.savedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
            pill.textContent = `☁️ Đã sao lưu mây ${hhmm}`;
        }
    } catch (_) {}
}

window.saveExamDraft = function saveExamDraft() {
    if (!state.isTestRunning || state.isReviewMode || !state.testMode) return;
    try {
        const draft = buildCurrentDraftObject();
        const key = getStudentDraftKey(draft.studentName, draft.studentClass, draft.isTeacher);
        const map = readDraftsMap();
        map[key] = draft;
        writeDraftsMap(map);

        const pill = document.getElementById('cbt-autosave-pill');
        if (pill) {
            const hhmmss = new Date(draft.savedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            pill.textContent = `💾 Đã lưu ${hhmmss}`;
            pill.classList.add('just-saved');
            clearTimeout(pill._flashTimer);
            pill._flashTimer = setTimeout(() => pill.classList.remove('just-saved'), 900);
        }

        // Trigger smart throttled cloud backup in background
        syncDraftToCloud(false, false);
    } catch (e) {
        console.warn('Auto-save draft failed:', e);
    }
};

function loadDraftFromUrlParam() {
    try {
        const params = new URLSearchParams(window.location.search);
        const token = params.get('resume');
        if (!token) return null;
        const jsonStr = decodeURIComponent(escape(atob(token)));
        const parsed = JSON.parse(jsonStr);
        const decoded = decodeDraftCompact(parsed);
        if (decoded) {
            // Save into local map & strip ?resume from URL so reload doesn't re-apply stale link
            const map = readDraftsMap();
            map[getStudentDraftKey(decoded.studentName, decoded.studentClass, false)] = decoded;
            writeDraftsMap(map);
            try {
                const cleanUrl = window.location.pathname;
                window.history.replaceState({}, '', cleanUrl);
            } catch (_) {}
        }
        return decoded;
    } catch (_) {
        return null;
    }
}

function loadExamDraftForCurrentUser() {
    const map = readDraftsMap();
    const key = getStudentDraftKey(state.studentName, state.studentClass, state.isTeacher);
    return map[key] || null;
}

function getLatestLocalDraft() {
    const map = readDraftsMap();
    const list = Object.values(map);
    if (!list.length) return null;
    list.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
    return list[0];
}

function clearExamDraft() {
    pendingResumeDraft = null;
    lastCloudDraftSig = '';
    lastCloudDraftAnsCount = 0;
    try {
        const map = readDraftsMap();
        const key = getStudentDraftKey(state.studentName, state.studentClass, state.isTeacher);
        if (map[key]) {
            delete map[key];
            writeDraftsMap(map);
        }
    } catch (_) {}
}

function checkLoginDraftNotice() {
    // First import any teacher-sent cross-device recovery link (?resume=...)
    const urlDraft = loadDraftFromUrlParam();
    const draft = urlDraft || getLatestLocalDraft();
    const banner = document.getElementById('login-draft-banner');
    if (!draft) {
        if (banner) banner.style.display = 'none';
        return;
    }
    const cfg = TEST_CONFIGS[draft.testId] || TEST_CONFIGS.test01;
    const ansCount = Object.keys(draft.answers || {}).length;
    const totalQ = draft.testMode === 'full' ? 200 : 100;
    const savedTime = new Date(draft.savedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const allDraftsCount = Object.keys(readDraftsMap()).length;

    if (!draft.isTeacher) {
        const nameEl = document.getElementById('fullName');
        const clsEl = document.getElementById('classCode');
        if (nameEl && !nameEl.value && draft.studentName) nameEl.value = draft.studentName;
        if (clsEl && !clsEl.value && draft.studentClass) clsEl.value = draft.studentClass;
    }

    if (banner) {
        const extraNote = allDraftsCount > 1 ? ` <em>(máy này đang giữ riêng ${allDraftsCount} bản nháp của ${allDraftsCount} học viên)</em>` : '';
        banner.innerHTML = `🔄 <strong>Phát hiện bài thi ${escapeHtml(cfg.shortName)} đang làm dở</strong> của <strong>${escapeHtml(draft.studentName)}</strong> (đã tự lưu <strong>${ansCount}/${totalQ} câu</strong> lúc ${savedTime}). Đăng nhập đúng tên &amp; lớp để tiếp tục ngay!${extraNote}`;
        banner.style.display = 'block';
    }
}

// ==========================================================================
// TEACHER FULL-EXAM VIEWER & CLOUD DRAFT RESCUE (CHỈ GIÁO VIÊN PTMN / GV)
// ==========================================================================
function stripVnTones(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

window.setTeacherViewerTab = function(tab) {
    teacherViewerTab = tab === 'drafts' ? 'drafts' : 'submitted';
    document.querySelectorAll('.tdraft-tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === teacherViewerTab);
    });
    renderTeacherCloudList();
};

window.setTeacherViewerDays = function(days) {
    teacherViewerDays = Number(days) || 30;
    openTeacherCloudDraftsModal();
};

window.onTeacherViewerSearch = function(val) {
    teacherViewerSearch = String(val || '').trim();
    renderTeacherCloudList();
};

function renderTeacherCloudList() {
    const body = document.getElementById('teacher-drafts-list');
    const subCnt = document.getElementById('tdraft-cnt-submitted');
    const drfCnt = document.getElementById('tdraft-cnt-drafts');
    if (subCnt) subCnt.textContent = teacherSubmittedCache.length;
    if (drfCnt) drfCnt.textContent = teacherCloudDraftsCache.length;
    if (!body) return;

    const q = stripVnTones(teacherViewerSearch);
    const list = teacherViewerTab === 'submitted' ? teacherSubmittedCache : teacherCloudDraftsCache;
    const filtered = list.filter(item => {
        if (!q) return true;
        const hay = stripVnTones(`${item.studentName} ${item.studentClass} ${item.testId || ''} ${item.topic || ''} ${item.result || ''}`);
        return hay.includes(q);
    });

    if (!filtered.length) {
        body.innerHTML = teacherViewerTab === 'submitted'
            ? `<div class="tdraft-empty">✨ Không tìm thấy bài đã nộp nào trong ${teacherViewerDays} ngày qua.</div>`
            : `<div class="tdraft-empty">✨ Không có bản nháp đang làm dở nào trong ${teacherViewerDays} ngày qua.</div>`;
        return;
    }

    if (teacherViewerTab === 'submitted') {
        body.innerHTML = filtered.map(item => {
            const idx = teacherSubmittedCache.indexOf(item);
            const hasFull = !!item.decoded;
            const cfg = hasFull ? (TEST_CONFIGS[item.decoded.testId] || TEST_CONFIGS.test01) : null;
            const ansCount = hasFull ? Object.keys(item.decoded.answers || {}).length : 0;
            const totalQ = hasFull ? (item.decoded.testMode === 'full' ? 200 : 100) : 200;
            const timeStr = item.timeStr || (hasFull ? new Date(item.decoded.savedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '');
            return `
                <div class="tdraft-card ${hasFull ? 'is-full-sub' : 'is-legacy-sub'}">
                    <div class="tdraft-info">
                        <div class="tdraft-student">
                            👤 <strong>${escapeHtml(item.studentName)}</strong>
                            <span class="tdraft-cls">${escapeHtml(item.studentClass)}</span>
                            ${hasFull ? '<span class="tdraft-badge-full">✅ Full 200 câu</span>' : '<span class="tdraft-badge-legacy">📄 Chỉ tóm tắt (bản cũ)</span>'}
                        </div>
                        <div class="tdraft-meta">
                            📝 <strong>${escapeHtml(cfg ? cfg.shortName : (item.topic || 'TOEIC'))}</strong>
                            • <strong style="color:#059669;">${escapeHtml(item.result || 'Đã nộp bài')}</strong>
                            ${hasFull ? `• Đã tô: <strong>${ansCount}/${totalQ}</strong>` : ''}
                            ${timeStr ? `• ${escapeHtml(timeStr)}` : ''}
                        </div>
                        ${!hasFull && item.summaryText ? `<pre class="tdraft-legacy-summary">${escapeHtml(item.summaryText)}</pre>` : ''}
                    </div>
                    <div class="tdraft-actions">
                        ${hasFull ? `
                            <button type="button" class="btn btn-primary btn-sm" onclick="inspectTeacherStudentExam('submitted', ${idx}, true)">🔍 Xem Full Bài Làm</button>
                            <button type="button" class="btn btn-secondary btn-sm" onclick="inspectTeacherStudentExam('submitted', ${idx}, false)">📊 Phiếu Chẩn Đoán</button>
                        ` : ''}
                    </div>
                </div>
            `;
        }).join('');
    } else {
        body.innerHTML = filtered.map(d => {
            const idx = teacherCloudDraftsCache.indexOf(d);
            const cfg = TEST_CONFIGS[d.testId] || TEST_CONFIGS.test01;
            const ansCount = Object.keys(d.answers || {}).length;
            const totalQ = d.testMode === 'full' ? 200 : 100;
            const modeLbl = d.testMode === 'listening' ? 'Listening' : (d.testMode === 'reading' ? 'Reading' : 'Full Test');
            const savedStr = new Date(d.savedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
            return `
                <div class="tdraft-card">
                    <div class="tdraft-info">
                        <div class="tdraft-student">👤 <strong>${escapeHtml(d.studentName)}</strong> <span class="tdraft-cls">${escapeHtml(d.studentClass)}</span></div>
                        <div class="tdraft-meta">📝 <strong>${escapeHtml(cfg.shortName)}</strong> (${modeLbl}) • Đã lưu: <strong style="color:#059669;">${ansCount}/${totalQ} câu</strong> • Còn: <strong>${formatTimeRemaining(d.timeLeft)}</strong> • Lưu lúc ${savedStr}</div>
                    </div>
                    <div class="tdraft-actions">
                        <button type="button" class="btn btn-primary btn-sm" onclick="inspectTeacherStudentExam('draft', ${idx}, true)">🔍 Xem Full Bài Làm</button>
                        <button type="button" class="btn btn-secondary btn-sm" onclick="inspectTeacherStudentExam('draft', ${idx}, false)">📊 Chấm &amp; Chẩn Đoán</button>
                        <button type="button" class="btn btn-secondary btn-sm" onclick="copyTeacherCloudDraftLink(${idx})">🔗 Copy Link Khôi Phục</button>
                    </div>
                </div>
            `;
        }).join('');
    }
}

window.openTeacherCloudDraftsModal = function() {
    if (!state.isTeacher) return;
    const modal = document.getElementById('teacher-drafts-modal');
    const body = document.getElementById('teacher-drafts-list');
    if (!modal || !body) return;

    modal.classList.add('active');
    body.innerHTML = `<div class="tdraft-loading">⏳ Đang tải danh sách bài làm học viên (${teacherViewerDays} ngày gần nhất) từ Google Sheet...</div>`;

    const url = `${CLOUD_DRAFT_ENDPOINT}?action=site_manage&siteId=toeicplacementtest&siteName=${encodeURIComponent('PHÒNG THI THỬ TOEIC')}&days=${teacherViewerDays}&classCode=ALL&key=${encodeURIComponent(CLOUD_TEACHER_KEY)}&_t=${Date.now()}`;

    fetch(url, { method: 'GET', redirect: 'follow' })
        .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(payload => {
            if (!payload || !payload.ok) throw new Error('Không đọc được dữ liệu từ Google Sheet');
            const subs = Array.isArray(payload.submissions) ? payload.submissions : [];

            const parsedDrafts = [];
            const parsedSubmitted = [];

            subs.forEach(sb => {
                const wt = String(sb.workText || '');
                const skill = String(sb.skillType || '').toUpperCase();
                const timeStr = sb.time || sb.createdAt || sb.timestamp || '';

                // 1. Check cloud drafts ([TOEIC_DRAFT_V2])
                const draftMatch = wt.match(/\[TOEIC_DRAFT_V2\]([\s\S]*?)\[\/TOEIC_DRAFT_V2\]/);
                if (draftMatch || skill.includes('BẢN NHÁP')) {
                    if (draftMatch) {
                        try {
                            const decoded = decodeDraftCompact(JSON.parse(draftMatch[1]));
                            if (decoded) {
                                decoded._cloudTime = timeStr;
                                parsedDrafts.push(decoded);
                            }
                        } catch (_) {}
                    }
                    return;
                }

                // 2. Official submissions (new full [TOEIC_SUBMISSION_V2] OR legacy summary-only)
                const subMatch = wt.match(/\[TOEIC_SUBMISSION_V2\]([\s\S]*?)\[\/TOEIC_SUBMISSION_V2\]/);
                let decoded = null;
                if (subMatch) {
                    try {
                        decoded = decodeDraftCompact(JSON.parse(subMatch[1]));
                    } catch (_) {}
                }
                const cleanSummary = wt.replace(/\[TOEIC_SUBMISSION_V2\][\s\S]*?\[\/TOEIC_SUBMISSION_V2\]/g, '').trim();
                parsedSubmitted.push({
                    studentName: sb.studentName || (decoded && decoded.studentName) || 'Học viên',
                    studentClass: sb.classCode || (decoded && decoded.studentClass) || '',
                    topic: sb.topic || '',
                    result: sb.result || '',
                    timeStr,
                    summaryText: cleanSummary,
                    decoded,
                    sortTs: (decoded && decoded.savedAt) ? decoded.savedAt : (Date.parse(timeStr) || 0)
                });
            });

            // Deduplicate drafts by student + test + mode (keep newest)
            const latestByKey = {};
            parsedDrafts.forEach(d => {
                const k = `${getStudentDraftKey(d.studentName, d.studentClass, false)}|${d.testId}|${d.testMode}`;
                if (!latestByKey[k] || d.savedAt > latestByKey[k].savedAt) {
                    latestByKey[k] = d;
                }
            });

            teacherCloudDraftsCache = Object.values(latestByKey).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
            teacherSubmittedCache = parsedSubmitted.sort((a, b) => (b.sortTs || 0) - (a.sortTs || 0));

            // Sync active tab pills & render
            document.querySelectorAll('.tdraft-tab-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.tab === teacherViewerTab);
            });
            renderTeacherCloudList();
        })
        .catch(err => {
            body.innerHTML = `<div class="tdraft-empty" style="color:#dc2626;">⚠️ Không tải được danh sách bài làm: ${escapeHtml(err && err.message ? err.message : String(err))}</div>`;
        });
};

window.closeTeacherCloudDraftsModal = function() {
    const modal = document.getElementById('teacher-drafts-modal');
    if (modal) modal.classList.remove('active');
};

window.inspectTeacherStudentExam = function(source, idx, openFullCbtDirectly) {
    const record = source === 'submitted'
        ? (teacherSubmittedCache[idx] && teacherSubmittedCache[idx].decoded)
        : teacherCloudDraftsCache[idx];
    if (!record) return;

    closeTeacherCloudDraftsModal();
    resetActiveTestSession();

    selectTest(record.testId);
    setSidebarActive(record.testId);
    const cfg = getCurrentTestConfig();

    state.inspectingStudent = { name: record.studentName, cls: record.studentClass };
    state.testMode = record.testMode;
    state.answers = { ...(record.answers || {}) };
    state.tabSwitchCount = record.tabSwitchCount || 0;
    state.isTestRunning = false;
    state.isReviewMode = true;

    const results = calculateScore();
    const scoreSummary = record.testMode === 'listening'
        ? `L: ${results.listeningScore}/495 (${results.listeningCorrect}/100)`
        : (record.testMode === 'reading'
            ? `R: ${results.readingScore}/495 (${results.readingCorrect}/100)`
            : `Tổng: ${results.totalScore}/990 (L:${results.listeningScore} • R:${results.readingScore})`);

    // Show student identity in header badge & review action bar
    const testBadge = document.getElementById('active-test-badge');
    const testBadgeName = document.getElementById('active-test-name');
    if (testBadge && testBadgeName) {
        testBadgeName.textContent = `👩‍🏫 ${record.studentName} • ${cfg.shortName}`;
        testBadge.style.display = 'inline-flex';
    }
    document.getElementById('header-timer').style.display = 'none';
    document.getElementById('header-submit').style.display = 'block';
    btnSubmit.style.display = 'none';
    const reviewHeaderActions = document.getElementById('review-header-actions');
    if (reviewHeaderActions) reviewHeaderActions.style.display = 'flex';

    // Collapse left sidebar so teacher has maximum room for full 200-question review
    const shell = document.querySelector('.app-shell');
    if (shell) {
        shell.classList.add('sidebar-collapsed');
        shell.classList.remove('sidebar-mobile-open');
    }

    const note = `👩‍🏫 Bài làm của: ${record.studentName} (${record.studentClass}) • ${scoreSummary}`;
    if (window.CBT && window.CBT.canUse(record.testId)) {
        window.CBT.openReviewForRecord(record.testId, record.testMode, note);
    }

    if (!openFullCbtDirectly) {
        showResults(results);
    }
};

window.gradeTeacherCloudDraft = function(idx) {
    window.inspectTeacherStudentExam('draft', idx, false);
};

window.copyTeacherCloudDraftLink = function(idx) {
    const d = teacherCloudDraftsCache[idx];
    if (!d) return;
    try {
        const compact = encodeDraftCompact(d);
        const token = btoa(unescape(encodeURIComponent(JSON.stringify(compact))));
        const baseUrl = window.location.origin + window.location.pathname;
        const link = `${baseUrl}?resume=${encodeURIComponent(token)}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(link).then(() => {
                alert(`✅ Đã copy link khôi phục bài thi cho học viên ${d.studentName}!\n\nCô gửi link này cho bạn ấy — bấm vào là khôi phục nguyên ${Object.keys(d.answers).length} câu đã làm trên bất kỳ máy nào.`);
            }).catch(() => {
                prompt(`Copy link khôi phục cho ${d.studentName}:`, link);
            });
        } else {
            prompt(`Copy link khôi phục cho ${d.studentName}:`, link);
        }
    } catch (e) {
        alert('Không thể tạo link khôi phục: ' + e.message);
    }
};

function openResumeDraftModal(draft) {
    pendingResumeDraft = draft;
    const modal = document.getElementById('resume-draft-modal');
    const summaryEl = document.getElementById('resume-draft-summary');
    const btnSubmitDraft = document.getElementById('btn-resume-draft-submit');
    if (!modal || !summaryEl) return;

    const cfg = TEST_CONFIGS[draft.testId] || TEST_CONFIGS.test01;
    const modeLabel = draft.testMode === 'listening' ? 'Chỉ Nghe (45p)' : (draft.testMode === 'reading' ? 'Chỉ Đọc (75p)' : 'Full Test (120p)');
    const ansCount = Object.keys(draft.answers || {}).length;
    const totalQ = draft.testMode === 'full' ? 200 : 100;
    const phaseLabel = draft.cbt && draft.cbt.phase === 'reading'
        ? '📖 Phần Reading'
        : (draft.cbt && draft.cbt.phase === 'listening' ? '🎧 Phần Listening' : '🎧 Chuẩn bị vào bài');
    const savedStr = new Date(draft.savedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit' });

    summaryEl.innerHTML = `
        <div class="resume-stat-row"><span>📝 Đề thi:</span><strong>${escapeHtml(cfg.shortName)} (${escapeHtml(cfg.title)})</strong></div>
        <div class="resume-stat-row"><span>🎯 Chế độ:</span><strong>${modeLabel} • ${phaseLabel}</strong></div>
        <div class="resume-stat-row"><span>✅ Tiến độ đã lưu:</span><strong style="color:#059669;">${ansCount} / ${totalQ} câu đã chọn</strong></div>
        <div class="resume-stat-row"><span>⏱️ Thời gian còn lại:</span><strong style="color:#4361ee;">${formatTimeRemaining(draft.timeLeft || 0)}</strong></div>
        <div class="resume-stat-row"><span>💾 Tự lưu lần cuối:</span><strong>${savedStr}</strong></div>
    `;

    if (btnSubmitDraft) {
        btnSubmitDraft.textContent = `📊 Nộp Bài Luôn Với ${ansCount} Câu Đã Lưu`;
        btnSubmitDraft.style.display = ansCount > 0 ? 'inline-flex' : 'none';
    }

    modal.classList.add('active');
}

function hydrateStateFromDraft(draft) {
    selectTest(draft.testId);
    setSidebarActive(draft.testId);
    const cfg = getCurrentTestConfig();

    state.testMode = draft.testMode;
    state.answers = { ...(draft.answers || {}) };
    state.timeLeft = Math.max(15, Number(draft.timeLeft) || 60);
    state.tabSwitchCount = Number(draft.tabSwitchCount) || 0;
    state.isReviewMode = false;
    state.isTestRunning = true;
    clearInterval(state.timerInterval);
    updateTabBadge();

    const testBadge = document.getElementById('active-test-badge');
    const testBadgeName = document.getElementById('active-test-name');
    if (testBadge && testBadgeName) {
        testBadgeName.textContent = cfg.shortName;
        testBadge.style.display = 'inline-flex';
    }

    const reviewHeaderActions = document.getElementById('review-header-actions');
    if (reviewHeaderActions) reviewHeaderActions.style.display = 'none';

    const shell = document.querySelector('.app-shell');
    if (shell) {
        shell.classList.add('sidebar-collapsed');
        shell.classList.remove('sidebar-mobile-open');
    }
    const backdrop = document.getElementById('sidebar-backdrop');
    if (backdrop) backdrop.classList.remove('active');

    document.getElementById('header-timer').style.display = 'block';
    document.getElementById('header-submit').style.display = 'block';
    const totalQ = draft.testMode === 'full' ? 200 : 100;
    btnSubmit.innerText = `Nộp Bài (${Object.keys(state.answers).length}/${totalQ})`;
    btnSubmit.style.display = 'block';
}

function resumeSavedDraft() {
    const draft = pendingResumeDraft || loadExamDraftForCurrentUser();
    const modal = document.getElementById('resume-draft-modal');
    if (modal) modal.classList.remove('active');
    if (!draft) return;

    hydrateStateFromDraft(draft);

    if (window.CBT && window.CBT.canUse(draft.testId)) {
        window.CBT.restore(draft);
    } else {
        // Legacy PDF viewer restore fallback
        document.getElementById('home-section').classList.remove('active');
        const lobbySec = document.getElementById('test-lobby-section');
        if (lobbySec) lobbySec.classList.remove('active');
        document.getElementById('pdf-section').classList.add('active');
        document.querySelector('.split-right').style.display = 'flex';
        const tabs = document.querySelector('.test-tabs');
        if (tabs) tabs.style.display = draft.testMode === 'full' ? 'flex' : 'none';
        timerDisplay.classList.remove('warning');
        timerDisplay.textContent = formatTimeRemaining(state.timeLeft);
        renderBubbleSheet(draft.testMode);
        startTimer();
    }
}

function submitSavedDraftNow() {
    const draft = pendingResumeDraft || loadExamDraftForCurrentUser();
    if (!draft) return;
    const ansCount = Object.keys(draft.answers || {}).length;
    if (!confirm(`Bạn muốn chấm điểm và nộp bài ngay với ${ansCount} câu đã tự động lưu?`)) return;

    const modal = document.getElementById('resume-draft-modal');
    if (modal) modal.classList.remove('active');

    hydrateStateFromDraft(draft);
    // Activate CBT container so "Xem Lại Bài Thi" after submitting works seamlessly!
    if (window.CBT && window.CBT.canUse(draft.testId)) {
        window.CBT.restore(draft);
        if (audio) audio.pause();
    } else {
        renderBubbleSheet(draft.testMode);
    }
    submitTest();
}

function discardSavedDraft() {
    if (!confirm('Bạn có chắc muốn xóa bản nháp bài thi đang làm dở để bắt đầu làm mới hoàn toàn không?')) return;
    clearExamDraft();
    const modal = document.getElementById('resume-draft-modal');
    if (modal) modal.classList.remove('active');
}

function goHome() {
    resetActiveTestSession();
    setSidebarActive('home');
    const lobbySec = document.getElementById('test-lobby-section');
    if (lobbySec) lobbySec.classList.remove('active');
    document.getElementById('home-section').classList.add('active');
    const shell = document.querySelector('.app-shell');
    if (shell && window.innerWidth > 960) {
        shell.classList.remove('sidebar-collapsed');
    }
}

// Light/Dark Theme Toggle (Bật Đèn / Tắt Đèn)
function applyTheme(isDark) {
    document.body.classList.toggle('dark-theme', isDark);
    const icon = document.getElementById('theme-toggle-icon');
    const label = document.getElementById('theme-toggle-label');
    const btn = document.getElementById('theme-toggle-btn');
    if (icon) {
        icon.className = isDark ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
    }
    if (label) {
        label.textContent = isDark ? 'Bật Đèn' : 'Tắt Đèn';
    }
    if (btn) {
        btn.title = isDark ? 'Chuyển sang giao diện sáng (Bật Đèn)' : 'Chuyển sang giao diện tối (Tắt Đèn)';
    }
}

function initThemeToggle() {
    let savedDark = false;
    try {
        savedDark = localStorage.getItem('toeic_placement_theme') === 'dark';
    } catch (e) {}
    applyTheme(savedDark);

    const btn = document.getElementById('theme-toggle-btn');
    if (btn) {
        btn.addEventListener('click', () => {
            const nextDark = !document.body.classList.contains('dark-theme');
            applyTheme(nextDark);
            try {
                localStorage.setItem('toeic_placement_theme', nextDark ? 'dark' : 'light');
            } catch (e) {}
        });
    }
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
    state.reviewFilter = 'all';
    resultModal.classList.remove('active');
    btnSubmit.style.display = 'none';

    const reviewHeaderActions = document.getElementById('review-header-actions');
    if (reviewHeaderActions) reviewHeaderActions.style.display = 'flex';

    // Delegate to CBT Review Mode when test was taken in CBT interface
    if (window.CBT && window.CBT.isActive()) {
        window.CBT.enterReviewMode();
        return;
    }

    const reviewFilterBar = document.getElementById('review-filter-bar');
    if (reviewFilterBar) reviewFilterBar.classList.remove('hidden');

    // Unlock audio player in Review Mode so students can replay/seek while reading transcript
    if (audio) {
        audio.controls = true;
        const btnPlayAudio = document.getElementById('btn-play-audio');
        if (btnPlayAudio) btnPlayAudio.style.display = 'none';
        if (audioOverlay) audioOverlay.classList.add('hidden');
        const audioNotice = document.querySelector('.audio-notice');
        if (audioNotice) {
            audioNotice.textContent = '🎧 Chế độ Xem Lại: Bạn có thể tua và nghe lại Audio thoải mái.';
            audioNotice.style.color = '#059669';
        }
    }

    // Reset filter pills UI
    document.querySelectorAll('.rev-filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === 'all');
    });

    const questions = state.testData.questions;
    questions.forEach(q => {
        const userAns = state.answers[q.id];
        const correctAns = q.answer;
        const row = document.getElementById(`bubble-row-${q.id}`);
        const iconEl = document.getElementById(`rev-icon-${q.id}`);

        if (row) {
            row.classList.add('review-clickable');
            row.classList.remove('rev-hidden', 'review-active');
            row.dataset.revStatus = !userAns ? 'skipped' : (userAns === correctAns ? 'correct' : 'wrong');
        }
        if (iconEl) {
            if (!userAns) {
                iconEl.textContent = '–';
                iconEl.className = 'rev-row-icon skip';
            } else if (userAns === correctAns) {
                iconEl.textContent = '✓';
                iconEl.className = 'rev-row-icon ok';
            } else {
                iconEl.textContent = '✗';
                iconEl.className = 'rev-row-icon bad';
            }
        }
        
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

    // Open the first question of the active test mode automatically
    const firstQId = state.testMode === 'reading' ? 101 : 1;
    openQuestionReview(firstQId);
}

window.handleBubbleRowClick = function(qId) {
    if (!state.isReviewMode) return;
    openQuestionReview(qId);
};

window.setReviewFilter = function(filter) {
    state.reviewFilter = filter;
    document.querySelectorAll('.rev-filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === filter);
    });
    document.querySelectorAll('.bubble-row.review-clickable').forEach(row => {
        const status = row.dataset.revStatus;
        const shouldShow = (filter === 'all') || (status === filter);
        row.classList.toggle('rev-hidden', !shouldShow);
    });
};

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function formatTranscriptHtml(str) {
    if (!str) return '';
    return escapeHtml(str)
        .split('\n')
        .map(line => {
            const trimmed = line.trim();
            if (!trimmed) return '<div class="tr-spacer"></div>';
            let formatted = trimmed;
            // Highlight speaker turns (W:, M:, M1:, M2:, W1:, W2:, Q:, Câu hỏi:, Nữ:, Nam:, etc.)
            formatted = formatted.replace(
                /^((?:[WM]\d?|Q|Câu hỏi|Người nói|Nữ\s*\d?|Nam\s*\d?|Người (?:nữ|nam)\s*\d?):)\s*/i,
                (m, label) => {
                    const isWoman = /^(W|Nữ|Người nữ)/i.test(label);
                    const isMan = /^(M|Nam|Người nam)/i.test(label);
                    const cls = isWoman ? 'tr-spk-w' : (isMan ? 'tr-spk-m' : 'tr-spk-q');
                    return `<span class="tr-speaker ${cls}">${label}</span> `;
                }
            );
            // Highlight (A) (B) (C) (D) at line start
            formatted = formatted.replace(
                /^(\([A-D]\))\s*/,
                '<span class="tr-opt-tag">$1</span> '
            );
            return `<div class="tr-line">${formatted}</div>`;
        })
        .join('');
}

function formatInlineExp(text, correctAns) {
    let s = escapeHtml(text);
    // 1. Backtick keywords -> bold sky-blue pill
    s = s.replace(/`([^`]+)`/g, '<span class="exp-term">$1</span>');
    // 2. Bold markdown **...**
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    // 3. Double-quoted English/Vietnamese evidence quotes -> italic highlighted quote
    s = s.replace(/&quot;([^&]{3,}?)&quot;/g, '<span class="exp-quote">“$1”</span>');
    // 4. Option badges (A), (B), (C), (D)
    s = s.replace(/\(([A-D])\)/g, (m, letter) => {
        const cls = letter === correctAns ? 'exp-opt-badge is-correct' : 'exp-opt-badge';
        return `<span class="${cls}">(${letter})</span>`;
    });
    // 5. Styled arrows -> / →
    s = s.replace(/\s*(?:→|-&gt;)\s*/g, ' <span class="exp-arrow">→</span> ');
    // 6. Highlight conclusion phrases like "Chọn (X)", "chọn (X)", "Đáp án đúng là (X)"
    s = s.replace(/(Đáp án đúng(?:\s+là)?|Chọn|chọn)(\s*<span class="exp-opt-badge is-correct">)/g, '<strong class="exp-win-label">$1</strong>$2');
    return s;
}

function formatExplanationHtml(str, correctAns) {
    if (!str) return '';
    const labelRules = [
        { re: /^(Câu hỏi(?:\s*\([^)]+\))?|Dịch câu hỏi)\s*:\s*/i, cls: 'lbl-question', icon: '🎯' },
        { re: /^(Dạng câu hỏi)\s*:\s*/i, cls: 'lbl-type', icon: '🏷️' },
        { re: /^(Đáp án đúng)\s*:\s*/i, cls: 'lbl-answer', icon: '✅' },
        { re: /^(Dẫn chứng(?:\s*\([^)]+\))?|Bằng chứng|Kết hợp hình ảnh|Kết nối thông tin(?:\s+[^:]+)?)\s*:\s*/i, cls: 'lbl-evidence', icon: '🔍' },
        { re: /^(Phân tích(?:\s+[^:]+)?|Giải thích|Paraphrase|Suy luận)\s*:\s*/i, cls: 'lbl-analysis', icon: '💡' },
        { re: /^(Loại trừ|Loại các phương án khác|Đối chiếu loại trừ(?:\s*\([^)]+\))?)\s*:\s*/i, cls: 'lbl-distractor', icon: '🚫' },
        { re: /^(Dịch nghĩa(?:\s+[^:]+)?)\s*:\s*/i, cls: 'lbl-trans', icon: '🇻🇳' },
        { re: /^(Từ vựng(?:\s+[^:]+)?)\s*:\s*/i, cls: 'lbl-vocab', icon: '📚' }
    ];

    let inVocabBlock = false;
    return str.split('\n').map(rawLine => {
        const line = rawLine.trim();
        if (!line) return '';

        const isSubBullet = /^[-–]\s+/.test(line);
        const cleanLine = line.replace(/^[•\-–]\s+/, '');

        // Check section label match
        for (const rule of labelRules) {
            const match = cleanLine.match(rule.re);
            if (match) {
                const labelText = match[1];
                const rest = cleanLine.slice(match[0].length);
                inVocabBlock = (rule.cls === 'lbl-vocab');

                let restHtml = formatInlineExp(rest, correctAns);
                // Style vocabulary pairs: English word (Vietnamese meaning)
                if (rule.cls === 'lbl-vocab' && rest) {
                    restHtml = escapeHtml(rest).replace(
                        /([A-Za-z][A-Za-z0-9\s\-/'’]+?)\s*\(([^)]+)\)/g,
                        '<strong class="exp-vocab-en">$1</strong> <em class="exp-vocab-vi">($2)</em>'
                    );
                }
                const rowExtra = rule.cls === 'lbl-trans' ? ' exp-row-trans' :
                                 rule.cls === 'lbl-answer' ? ' exp-row-answer' :
                                 rule.cls === 'lbl-vocab' ? ' exp-row-vocab' : '';
                return `<div class="exp-row${rowExtra}">
                            <span class="exp-label ${rule.cls}">${rule.icon} ${escapeHtml(labelText)}:</span>
                            <span class="exp-row-content">${restHtml}</span>
                        </div>`;
            }
        }

        // Sub-bullet items (options - (A)..., vocab items - word: meaning, passage items - Đoạn 1...)
        if (isSubBullet) {
            const optMatch = cleanLine.match(/^\(([A-D])\)\s*/);
            if (optMatch) {
                const isCorrectOpt = optMatch[1] === correctAns;
                return `<div class="exp-sub-item ${isCorrectOpt ? 'is-correct-opt' : 'is-other-opt'}">${formatInlineExp(cleanLine, correctAns)}</div>`;
            }
            if (inVocabBlock && cleanLine.includes(':')) {
                const idx = cleanLine.indexOf(':');
                const word = cleanLine.slice(0, idx).trim();
                const meaning = cleanLine.slice(idx + 1).trim();
                return `<div class="exp-sub-item exp-vocab-line"><strong class="exp-vocab-en">${escapeHtml(word)}</strong>: <em class="exp-vocab-vi">${escapeHtml(meaning)}</em></div>`;
            }
            // Passage reference like "Đoạn 1 (E-mail): ..." or "Câu trước [132]: ..."
            const refMatch = cleanLine.match(/^((?:Đoạn|Văn bản|Câu trước|Câu sau|Câu)\s+[^:]+):\s*(.*)$/);
            if (refMatch) {
                return `<div class="exp-sub-item"><strong class="exp-ref-tag">${escapeHtml(refMatch[1])}:</strong> ${formatInlineExp(refMatch[2], correctAns)}</div>`;
            }
            return `<div class="exp-sub-item">${formatInlineExp(cleanLine, correctAns)}</div>`;
        }

        inVocabBlock = false;
        return `<div class="exp-row exp-paragraph">${formatInlineExp(cleanLine, correctAns)}</div>`;
    }).filter(Boolean).join('');
}

function getReviewQuestionRange() {
    if (state.testMode === 'listening') return { min: 1, max: 100 };
    if (state.testMode === 'reading') return { min: 101, max: 200 };
    return { min: 1, max: 200 };
}

function navigateReview(delta) {
    if (!state.isReviewMode || state.currentReviewQId === null) return;
    const range = getReviewQuestionRange();
    let nextId = state.currentReviewQId + delta;
    while (nextId >= range.min && nextId <= range.max) {
        const row = document.getElementById(`bubble-row-${nextId}`);
        if (!row || !row.classList.contains('rev-hidden')) {
            openQuestionReview(nextId);
            return;
        }
        nextId += delta;
    }
}

window.openQuestionReview = function(qId) {
    if (!state.isReviewMode || !state.testData || !state.testData.questions) return;
    const q = state.testData.questions.find(item => item.id === qId);
    if (!q) return;

    state.currentReviewQId = qId;

    // Auto-switch Listening/Reading tab if in full test mode and crossing 100/101
    if (state.testMode === 'full') {
        const isListening = qId <= 100;
        const lTabActive = document.getElementById('tab-listening').classList.contains('active');
        if (isListening && !lTabActive) switchSection('listening');
        else if (!isListening && lTabActive) switchSection('reading');
    }

    // Highlight active bubble row and scroll it into view gently
    document.querySelectorAll('.bubble-row.review-active').forEach(r => r.classList.remove('review-active'));
    const activeRow = document.getElementById(`bubble-row-${qId}`);
    if (activeRow) {
        activeRow.classList.add('review-active');
        activeRow.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    const panel = document.getElementById('review-detail-panel');
    const body = document.getElementById('review-panel-body');
    const qBadge = document.getElementById('rev-q-badge');
    const partBadge = document.getElementById('rev-part-badge');
    const statusBadge = document.getElementById('rev-status-badge');
    const ansSummary = document.getElementById('rev-ans-summary');
    const btnPrev = document.getElementById('btn-rev-prev');
    const btnNext = document.getElementById('btn-rev-next');

    const userAns = state.answers[qId];
    const correctAns = q.answer;
    const range = getReviewQuestionRange();

    qBadge.textContent = `Câu ${qId}`;
    partBadge.textContent = `Part ${q.part}`;

    if (!userAns) {
        statusBadge.textContent = '⬜ Chưa trả lời';
        statusBadge.className = 'rev-status-badge skipped';
        ansSummary.innerHTML = `Đáp án đúng: <strong style="color:#059669;">${correctAns}</strong>`;
    } else if (userAns === correctAns) {
        statusBadge.textContent = '✓ Chính xác';
        statusBadge.className = 'rev-status-badge correct';
        ansSummary.innerHTML = `Bạn chọn: <strong style="color:#059669;">${userAns}</strong>`;
    } else {
        statusBadge.textContent = '✗ Chưa đúng';
        statusBadge.className = 'rev-status-badge wrong';
        ansSummary.innerHTML = `Bạn chọn: <strong style="color:#dc2626;">${userAns}</strong> • Đáp án đúng: <strong style="color:#059669;">${correctAns}</strong>`;
    }

    if (btnPrev) btnPrev.disabled = qId <= range.min;
    if (btnNext) btnNext.disabled = qId >= range.max;

    let html = '';

    // 1. Question & Options (show if real questionText or non-placeholder options exist)
    const hasRealOptions = Array.isArray(q.options) && q.options.some(o => {
        const text = typeof o === 'string' ? o : (o && o.text) || '';
        return text && !/^Lựa chọn [A-D]$/.test(text.trim());
    });

    if (q.questionText || hasRealOptions) {
        html += `<div class="rev-section">
                    <div class="rev-section-title q-title">📋 Câu hỏi &amp; Phương án</div>`;
        if (q.questionText) {
            html += `<div class="rev-question-text">${escapeHtml(q.questionText)}</div>`;
        }
        if (hasRealOptions) {
            const letters = ['A', 'B', 'C', 'D'];
            html += `<div class="rev-options-list">`;
            q.options.forEach((opt, idx) => {
                const letter = letters[idx] || '';
                const rawText = typeof opt === 'string' ? opt : (opt && opt.text) || '';
                const formatted = /^\([A-D]\)/.test(rawText.trim()) ? rawText : `(${letter}) ${rawText}`;
                let cls = 'rev-option-item';
                if (letter === correctAns) cls += ' is-correct';
                else if (letter === userAns && userAns !== correctAns) cls += ' is-wrong-user';
                html += `<div class="${cls}">${escapeHtml(formatted)}</div>`;
            });
            html += `</div>`;
        }
        html += `</div>`;
    }

    // 2. Transcript (for Listening Part 1-4)
    const hasRealTranscript = q.transcript && q.transcript.trim() && !q.transcript.includes('chưa được nhập');
    if (q.part <= 4 && hasRealTranscript) {
        const hasVi = q.transcriptVi && q.transcriptVi.trim();
        html += `<div class="rev-section transcript-box">
                    <div class="rev-section-title tr-title">🎧 Transcript Listening</div>`;
        if (hasVi) {
            html += `<div class="rev-transcript-grid">
                        <div class="rev-transcript-col">
                            <div class="rev-transcript-lang">English (Nguyên văn)</div>
                            <div class="rev-transcript-text">${formatTranscriptHtml(q.transcript)}</div>
                        </div>
                        <div class="rev-transcript-col">
                            <div class="rev-transcript-lang">Tiếng Việt (Dịch nghĩa)</div>
                            <div class="rev-transcript-text vi">${formatTranscriptHtml(q.transcriptVi)}</div>
                        </div>
                    </div>`;
        } else {
            html += `<div class="rev-transcript-col">
                        <div class="rev-transcript-text">${formatTranscriptHtml(q.transcript)}</div>
                     </div>`;
        }
        html += `</div>`;
    }

    // 3. Detailed Explanation
    const hasRealExp = q.explanation && q.explanation.trim() && !q.explanation.includes('chưa được nhập');
    html += `<div class="rev-section exp-box">
                <div class="rev-section-title exp-title">💡 Giải thích đáp án chi tiết</div>
                <div class="rev-explanation-text">${
                    hasRealExp
                        ? formatExplanationHtml(q.explanation, correctAns)
                        : 'Giải thích chi tiết cho đề thi này đang được cập nhật.'
                }</div>
             </div>`;

    body.innerHTML = html;
    body.scrollTop = 0;
    panel.classList.remove('hidden');
};

