/* ==========================================================================
   IIG COMPUTER-BASED TEST (CBT) ENGINE FOR TOEIC PLACEMENT TEST
   Synchronizes official Listening audio with screens, provides split-screen
   Reading (Parts 6-7), Flagging, Question Navigator, and CBT Review Mode.
   ========================================================================== */

(function() {
    const DIRECTIONS = {
        dir_p1: {
            part: 1,
            badge: 'LISTENING TEST • PART 1 DIRECTIONS',
            title: 'Part 1: Photographs (Mô tả tranh — 6 câu)',
            text: 'For each question in this part, you will hear four statements about a picture. Select the one statement that best describes what you see in the picture. The statements will not be printed on screen and will be spoken only one time.',
            vi: 'Với mỗi câu hỏi trong Part 1, bạn sẽ nghe 4 câu mô tả về bức tranh. Hãy chọn 1 đáp án (A, B, C hoặc D) mô tả chính xác nhất nội dung bức tranh. Các câu mô tả chỉ đọc 1 lần duy nhất.',
            showExample: true
        },
        dir_p2: {
            part: 2,
            badge: 'LISTENING TEST • PART 2 DIRECTIONS',
            title: 'Part 2: Question-Response (Hỏi & Đáp — 25 câu)',
            text: 'You will hear a question or statement and three responses spoken in English. They will not be printed on screen and will be spoken only one time. Select the best response to the question or statement and click (A), (B), or (C).',
            vi: 'Bạn sẽ nghe 1 câu hỏi hoặc câu phát biểu và 3 phương án phản hồi (A, B, C). Màn hình không hiển thị chữ — hãy lắng nghe kỹ và chọn câu trả lời hợp lý nhất.'
        },
        dir_p3: {
            part: 3,
            badge: 'LISTENING TEST • PART 3 DIRECTIONS',
            title: 'Part 3: Conversations (Đoạn hội thoại — 39 câu)',
            text: 'You will hear some conversations between two or more people. You will be asked to answer three questions about what the speakers say in each conversation. Select the best response to each question and mark (A), (B), (C), or (D).',
            vi: 'Bạn sẽ nghe các đoạn hội thoại giữa 2–3 người. Mỗi đoạn hiển thị trọn bộ 3 câu hỏi trên màn hình (các đoạn cuối kèm hình ảnh/biểu đồ). Đọc nhanh câu hỏi trong lúc băng đọc hướng dẫn.'
        },
        dir_p4: {
            part: 4,
            badge: 'LISTENING TEST • PART 4 DIRECTIONS',
            title: 'Part 4: Talks (Bài nói ngắn — 30 câu)',
            text: 'You will hear some talks given by a single speaker. You will be asked to answer three questions about what the speaker says in each talk. Select the best response to each question and mark (A), (B), (C), or (D).',
            vi: 'Bạn sẽ nghe các bài nói độc thoại (thông báo, tin nhắn thoại, quảng cáo, bản tin...). Mỗi bài nói đi kèm 3 câu hỏi hiển thị cùng lúc trên màn hình.'
        }
    };

    const cbtState = {
        active: false,
        testId: null,
        mode: null, // 'listening' | 'reading' | 'full'
        phase: null, // 'soundcheck' | 'listening' | 'reading' | 'review'
        screens: [],
        screenIdx: 0,
        flags: {},
        navOpen: false,
        navFilter: 'all',
        audioSyncHandler: null,
        audioEndedHandler: null,
        replayStopAt: null,
        volume: 0.9,
        reviewHeaderNote: ''
    };

    function getCbtData() {
        return window.CBT_DATA && cbtState.testId ? window.CBT_DATA[cbtState.testId] : null;
    }

    function getQuestionById(qid) {
        if (!state.testData || !state.testData.questions) return null;
        return state.testData.questions.find(q => q.id === qid) || null;
    }

    function buildScreens(cbtData, mode) {
        const screens = [];

        // 1. Listening screens (58 screens from audioTimeline)
        if (mode === 'listening' || mode === 'full') {
            cbtData.audioTimeline.forEach(seg => {
                if (seg.id.startsWith('dir_')) {
                    const d = DIRECTIONS[seg.id];
                    screens.push({
                        id: seg.id,
                        section: 'listening',
                        type: 'direction',
                        part: d.part,
                        title: d.title,
                        direction: d,
                        questionIds: [],
                        start: seg.start,
                        end: seg.end
                    });
                } else {
                    const numPart = seg.id.replace('q_', '');
                    let qIds = [];
                    if (numPart.includes('-')) {
                        const [a, b] = numPart.split('-').map(Number);
                        for (let k = a; k <= b; k++) qIds.push(k);
                    } else {
                        qIds = [Number(numPart)];
                    }
                    const firstId = qIds[0];
                    const part = firstId <= 6 ? 1 : firstId <= 31 ? 2 : firstId <= 70 ? 3 : 4;
                    const image = part === 1
                        ? (cbtData.part1Images && cbtData.part1Images[firstId])
                        : (cbtData.listeningGraphics && cbtData.listeningGraphics[numPart]);

                    screens.push({
                        id: seg.id,
                        section: 'listening',
                        type: part === 1 ? 'part1' : part === 2 ? 'part2' : (image ? 'lc_graphic' : 'lc_group'),
                        part,
                        questionIds: qIds,
                        image: image || null,
                        start: seg.start,
                        end: seg.end
                    });
                }
            });
        }

        // 2. Reading screens (30 Part 5 + 4 Part 6 + 15 Part 7)
        if (mode === 'reading' || mode === 'full') {
            for (let i = 101; i <= 130; i++) {
                screens.push({
                    id: `q_${i}`,
                    section: 'reading',
                    type: 'part5',
                    part: 5,
                    questionIds: [i]
                });
            }
            cbtData.readingPassages.forEach(group => {
                screens.push({
                    id: group.groupId,
                    section: 'reading',
                    type: group.part === 6 ? 'part6' : 'part7',
                    part: group.part,
                    questionIds: group.questionIds,
                    passageGroup: group
                });
            });
        }

        return screens;
    }

    function detachAudioListeners() {
        if (!audio) return;
        if (cbtState.audioSyncHandler) {
            audio.removeEventListener('timeupdate', cbtState.audioSyncHandler);
            cbtState.audioSyncHandler = null;
        }
        if (cbtState.audioEndedHandler) {
            audio.removeEventListener('ended', cbtState.audioEndedHandler);
            cbtState.audioEndedHandler = null;
        }
    }

    function playTestChime() {
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            const ctx = new AudioCtx();
            const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5 pleasant chord
            notes.forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.14);
                gain.gain.setValueAtTime(0.18 * cbtState.volume, ctx.currentTime + idx * 0.14);
                gain.gain.exponentialRampToValueAtTime(0.005, ctx.currentTime + idx * 0.14 + 0.35);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(ctx.currentTime + idx * 0.14);
                osc.stop(ctx.currentTime + idx * 0.14 + 0.38);
            });
        } catch (e) {}
    }

    function setAudioVolume(val) {
        cbtState.volume = Math.max(0, Math.min(1, parseFloat(val)));
        if (audio) audio.volume = cbtState.volume;
        document.querySelectorAll('.cbt-vol-slider').forEach(el => {
            el.value = Math.round(cbtState.volume * 100);
        });
        const label = document.getElementById('cbt-sc-vol-pct');
        if (label) label.textContent = `${Math.round(cbtState.volume * 100)}%`;
    }

    function updateSubmitCount() {
        const answered = Object.keys(state.answers).length;
        const totalQ = cbtState.mode === 'full' ? 200 : 100;
        btnSubmit.innerText = `Nộp Bài (${answered}/${totalQ})`;
        const progPill = document.getElementById('cbt-progress-pill');
        if (progPill) progPill.textContent = `Đã làm: ${answered}/${totalQ}`;
    }

    function renderSoundCheck() {
        const container = document.getElementById('cbt-section');
        const cfg = getCurrentTestConfig();
        const modeLabel = cbtState.mode === 'full'
            ? 'FULL TEST (Listening 45p → Reading 75p)'
            : 'LISTENING TEST (100 câu • 45 phút)';

        container.innerHTML = `
            <div class="cbt-root">
                <div class="cbt-soundcheck-wrap">
                    <div class="cbt-soundcheck-card cat-frame-card">
                        <div class="cbt-sc-icon">🎧</div>
                        <h2 class="cbt-sc-title">KIỂM TRA ÂM THANH &amp; TAI NGHE</h2>
                        <p class="cbt-sc-desc">
                            <strong>${escapeHtml(cfg.shortName)}</strong> • ${modeLabel}<br>
                            Vui lòng bấm <strong>Nghe thử âm thanh</strong> và chỉnh âm lượng phù hợp trước khi vào phòng thi máy CBT chuẩn IIG.
                        </p>

                        <div class="cbt-sc-controls">
                            <button type="button" class="cbt-sc-test-btn" id="cbt-btn-sound-test">
                                🔊 Nghe Thử Âm Thanh (Sound Check)
                            </button>
                            <div class="cbt-sc-vol-row">
                                <span>🔉 Âm lượng:</span>
                                <input type="range" class="cbt-vol-slider" min="10" max="100" value="${Math.round(cbtState.volume * 100)}">
                                <span id="cbt-sc-vol-pct">${Math.round(cbtState.volume * 100)}%</span>
                            </div>
                        </div>

                        <div class="cbt-sc-rules">
                            <strong>📋 Quy tắc giao diện thi máy chuẩn IIG:</strong>
                            <ul>
                                <li>• <strong>Phần Listening (45 phút):</strong> Audio tự phát 1 lần duy nhất từ Part 1 Directions → Câu 100; màn hình tự động chuyển câu theo đúng nhịp băng nghe.</li>
                                ${cbtState.mode === 'full' ? '<li>• <strong>Phần Reading (75 phút):</strong> Tự động mở ngay sau khi Listening kết thúc. Bạn được tự do chuyển câu, chia đôi màn hình đọc Part 6–7 và 🚩 cắm cờ câu phân vân.</li>' : ''}
                                <li>• <strong>Sau khi nộp bài:</strong> Bấm <em>Xem Lại Bài Thi</em> để xem đáp án đúng/sai, nghe lại từng câu, đọc Transcript song ngữ và Giải thích chi tiết 200 câu.</li>
                            </ul>
                        </div>

                        <button type="button" class="cbt-sc-start-btn" id="cbt-btn-begin-listening">
                            ▶ BẮT ĐẦU THI NGAY (PHÁT AUDIO)
                        </button>
                    </div>
                </div>
            </div>
        `;

        const btnTest = document.getElementById('cbt-btn-sound-test');
        if (btnTest) btnTest.addEventListener('click', playTestChime);

        container.querySelectorAll('.cbt-vol-slider').forEach(slider => {
            slider.addEventListener('input', e => setAudioVolume(e.target.value / 100));
        });

        const btnBegin = document.getElementById('cbt-btn-begin-listening');
        if (btnBegin) {
            btnBegin.addEventListener('click', beginListeningPhase);
        }
    }

    function attachListeningAudioSync() {
        if (!audio) return;
        detachAudioListeners();
        audio.volume = cbtState.volume;
        audio.controls = false;

        cbtState.audioSyncHandler = () => {
            if (!cbtState.active) return;

            // Review mode single-segment replay auto-stop
            if (cbtState.phase === 'review' && cbtState.replayStopAt !== null) {
                if (audio.currentTime >= cbtState.replayStopAt) {
                    audio.pause();
                    cbtState.replayStopAt = null;
                    updateReplayBtnState(false);
                }
                return;
            }

            if (cbtState.phase !== 'listening') return;
            const t = audio.currentTime;

            // Update audio progress bar
            const fill = document.getElementById('cbt-audio-bar-fill');
            const timeTxt = document.getElementById('cbt-audio-time-txt');
            if (fill && audio.duration) {
                fill.style.width = `${Math.min(100, (t / audio.duration) * 100)}%`;
            }
            if (timeTxt && audio.duration) {
                timeTxt.textContent = `${formatMinSec(t)} / ${formatMinSec(audio.duration)}`;
            }

            // Auto-advance screen to match current audio timestamp
            const lcScreens = cbtState.screens;
            let matchedIdx = cbtState.screenIdx;
            for (let i = 0; i < lcScreens.length; i++) {
                const sc = lcScreens[i];
                if (sc.section !== 'listening') break;
                if (t >= sc.start && t < sc.end) {
                    matchedIdx = i;
                    break;
                }
            }
            if (matchedIdx !== cbtState.screenIdx) {
                cbtState.screenIdx = matchedIdx;
                renderCurrentScreen();
                if (window.saveExamDraft) window.saveExamDraft();
            }
        };

        cbtState.audioEndedHandler = () => {
            if (!cbtState.active || cbtState.phase !== 'listening') return;
            if (cbtState.mode === 'full') {
                transitionToReadingPhase(true);
            } else {
                alert('Phần thi Listening đã kết thúc! Hệ thống sẽ chấm điểm bài làm của bạn.');
                submitTest();
            }
        };

        audio.addEventListener('timeupdate', cbtState.audioSyncHandler);
        audio.addEventListener('ended', cbtState.audioEndedHandler);
    }

    function beginListeningPhase() {
        cbtState.phase = 'listening';
        cbtState.screenIdx = 0;

        // Start 45-minute timer for Listening section (in Full Test, Reading gets its own 75m right after!)
        clearInterval(state.timerInterval);
        state.timeLeft = 45 * 60;
        timerDisplay.classList.remove('warning');
        timerDisplay.textContent = formatTimeRemaining(state.timeLeft);
        startCbtTimer();

        renderCbtShell();
        renderCurrentScreen();
        if (window.saveExamDraft) window.saveExamDraft();

        // Start audio playback & auto-sync
        if (audio) {
            attachListeningAudioSync();
            audio.currentTime = 0;
            audio.play().catch(err => {
                console.error('CBT audio play failed:', err);
                const resumeBtn = document.getElementById('cbt-btn-resume-audio');
                if (resumeBtn) resumeBtn.style.display = 'inline-flex';
                alert('Trình duyệt tạm chặn phát Audio tự động. Vui lòng bấm nút ▶ Phát Audio trên thanh công cụ.');
            });
        }
    }

    function transitionToReadingPhase(fromListeningEnd) {
        if (audio) {
            audio.pause();
        }
        cbtState.phase = 'reading';

        // Find first Reading screen (Q101)
        const firstReadingIdx = cbtState.screens.findIndex(s => s.section === 'reading');
        cbtState.screenIdx = firstReadingIdx >= 0 ? firstReadingIdx : 0;

        // Start separate 75-minute Reading timer (authentic IIG CBT rule!)
        clearInterval(state.timerInterval);
        state.timeLeft = 75 * 60;
        timerDisplay.classList.remove('warning');
        timerDisplay.textContent = formatTimeRemaining(state.timeLeft);
        startCbtTimer();

        if (fromListeningEnd) {
            alert('🎧 Phần thi LISTENING đã kết thúc!\n\n📖 Hệ thống tự động chuyển sang phần READING (75 phút). Bạn có thể tự do chuyển câu và cắm cờ xem lại.');
        }

        renderCbtShell();
        renderCurrentScreen();
        if (window.saveExamDraft) window.saveExamDraft();
    }

    function startCbtTimer() {
        clearInterval(state.timerInterval);
        state.timerInterval = setInterval(() => {
            state.timeLeft--;
            if (state.timeLeft <= 0) {
                clearInterval(state.timerInterval);
                timerDisplay.textContent = '00:00:00';
                if (cbtState.phase === 'listening' && cbtState.mode === 'full') {
                    transitionToReadingPhase(true);
                } else {
                    alert('Đã hết thời gian làm bài. Hệ thống sẽ tự động nộp bài.');
                    submitTest();
                }
                return;
            }
            timerDisplay.textContent = formatTimeRemaining(state.timeLeft);
            if (state.timeLeft <= 300) {
                timerDisplay.classList.add('warning');
            }
            if (state.timeLeft % 5 === 0 && window.saveExamDraft) {
                window.saveExamDraft();
            }
        }, 1000);
    }

    function formatMinSec(sec) {
        const s = Math.max(0, Math.floor(sec || 0));
        const m = Math.floor(s / 60);
        const r = s % 60;
        return `${m.toString().padStart(2, '0')}:${r.toString().padStart(2, '0')}`;
    }

    function renderCbtShell() {
        const container = document.getElementById('cbt-section');
        const isListening = cbtState.phase === 'listening';
        const isReview = cbtState.phase === 'review';
        const showVol = isListening || isReview;
        const canSkipToReading = isListening && cbtState.mode === 'full' && state.isTeacher;

        container.innerHTML = `
            <div class="cbt-root">
                <div class="cbt-topbar">
                    <div class="cbt-topbar-left">
                        <span class="cbt-part-pill" id="cbt-part-pill">PART 1</span>
                        <span class="cbt-progress-pill" id="cbt-progress-pill">Đã làm: 0/200</span>
                        <span class="cbt-section-status ${isListening ? 'is-listening' : ''}" id="cbt-section-status">
                            ${isReview ? (cbtState.reviewHeaderNote ? escapeHtml(cbtState.reviewHeaderNote) : '📖 Chế độ Xem Lại &amp; Giải Chi Tiết') : isListening ? '🎧 Đang thi Listening (tự chuyển câu)' : '📖 Đang thi Reading (tự do chuyển câu)'}
                        </span>
                        ${!isReview ? '<span class="cbt-autosave-pill" id="cbt-autosave-pill" title="Hệ thống tự động lưu bài vào máy sau mỗi đáp án">💾 Tự động lưu</span>' : ''}
                    </div>
                    <div class="cbt-topbar-right">
                        ${isListening ? `
                            <button type="button" class="cbt-tool-btn active" id="cbt-btn-resume-audio" style="display:none;">
                                ▶ Phát Audio
                            </button>
                        ` : ''}
                        ${showVol ? `
                            <div class="cbt-vol-inline" title="Chỉnh âm lượng tai nghe">
                                <span>🔊</span>
                                <input type="range" class="cbt-vol-slider" min="10" max="100" value="${Math.round(cbtState.volume * 100)}">
                            </div>
                        ` : ''}
                        ${canSkipToReading ? `
                            <button type="button" class="cbt-tool-btn" id="cbt-teacher-skip-rc" title="Chế độ Giáo viên: chuyển nhanh sang Reading">
                                ⏭ Chuyển Reading (GV)
                            </button>
                        ` : ''}
                        <button type="button" class="cbt-tool-btn" id="cbt-btn-nav-toggle">
                            📋 Bảng câu hỏi
                        </button>
                    </div>
                </div>

                <div class="cbt-stage">
                    <div id="cbt-stage-content" style="width:100%; height:100%; display:flex; overflow:hidden;"></div>

                    <!-- Slide-over Question Navigator Drawer -->
                    <aside class="cbt-nav-drawer ${cbtState.navOpen ? 'open' : ''}" id="cbt-nav-drawer">
                        <div class="cbt-nav-drawer-head">
                            <h4>📋 Bảng Điều Hướng Câu Hỏi</h4>
                            <button type="button" class="rev-ctrl-btn rev-ctrl-close" id="cbt-btn-nav-close">✕</button>
                        </div>
                        <div class="cbt-nav-legend" id="cbt-nav-legend"></div>
                        <div class="cbt-nav-filters" id="cbt-nav-filters"></div>
                        <div class="cbt-nav-grid-scroll" id="cbt-nav-grid-scroll"></div>
                    </aside>
                </div>

                <div class="cbt-bottombar" id="cbt-bottombar"></div>
            </div>
        `;

        container.querySelectorAll('.cbt-vol-slider').forEach(slider => {
            slider.addEventListener('input', e => setAudioVolume(e.target.value / 100));
        });

        const btnNav = document.getElementById('cbt-btn-nav-toggle');
        const btnNavClose = document.getElementById('cbt-btn-nav-close');
        if (btnNav) btnNav.addEventListener('click', () => toggleNavDrawer());
        if (btnNavClose) btnNavClose.addEventListener('click', () => toggleNavDrawer(false));

        const btnSkipRc = document.getElementById('cbt-teacher-skip-rc');
        if (btnSkipRc) btnSkipRc.addEventListener('click', () => transitionToReadingPhase(false));

        const btnResumeAudio = document.getElementById('cbt-btn-resume-audio');
        if (btnResumeAudio && audio) {
            btnResumeAudio.addEventListener('click', () => {
                audio.play().then(() => {
                    btnResumeAudio.style.display = 'none';
                }).catch(() => {});
            });
        }

        updateSubmitCount();
        renderNavDrawer();
    }

    function toggleNavDrawer(forceState) {
        cbtState.navOpen = typeof forceState === 'boolean' ? forceState : !cbtState.navOpen;
        const drawer = document.getElementById('cbt-nav-drawer');
        const btn = document.getElementById('cbt-btn-nav-toggle');
        if (drawer) drawer.classList.toggle('open', cbtState.navOpen);
        if (btn) btn.classList.toggle('active', cbtState.navOpen);
        if (cbtState.navOpen) renderNavDrawer();
    }

    function canFreeNavigateScreen(screen) {
        if (cbtState.phase === 'review') return true;
        if (state.isTeacher) return true;
        if (cbtState.phase === 'reading' && screen.section === 'reading') return true;
        return false;
    }

    function jumpToQuestionId(qid) {
        const idx = cbtState.screens.findIndex(s => s.questionIds && s.questionIds.includes(qid));
        if (idx === -1) return;
        const targetScreen = cbtState.screens[idx];
        if (!canFreeNavigateScreen(targetScreen)) return;

        // If teacher jumps in Listening, sync audio cursor too!
        if (cbtState.phase === 'listening' && state.isTeacher && targetScreen.section === 'listening' && audio) {
            audio.currentTime = targetScreen.start + 0.05;
        }
        if (cbtState.phase === 'review' && audio) {
            audio.pause();
            cbtState.replayStopAt = null;
        }

        cbtState.screenIdx = idx;
        renderCurrentScreen();
        if (window.saveExamDraft) window.saveExamDraft();
        if (window.innerWidth <= 900) toggleNavDrawer(false);

        // Scroll specific question card into view cleanly
        setTimeout(() => {
            const card = document.getElementById(`cbt-qcard-${qid}`);
            if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 40);
    }

    function navigateScreen(delta) {
        const nextIdx = cbtState.screenIdx + delta;
        if (nextIdx < 0 || nextIdx >= cbtState.screens.length) return;
        const target = cbtState.screens[nextIdx];
        if (!canFreeNavigateScreen(target)) return;

        if (cbtState.phase === 'listening' && state.isTeacher && target.section === 'listening' && audio) {
            audio.currentTime = target.start + 0.05;
        }
        if (cbtState.phase === 'review' && audio) {
            audio.pause();
            cbtState.replayStopAt = null;
        }

        cbtState.screenIdx = nextIdx;
        renderCurrentScreen();
        if (window.saveExamDraft) window.saveExamDraft();
    }

    function getCleanOptionText(qid, letter) {
        const q = getQuestionById(qid);
        const idx = ['A', 'B', 'C', 'D'].indexOf(letter);
        const raw = (q && q.options && idx >= 0 && q.options[idx]) ? q.options[idx] : '';
        return raw.replace(/^\([A-D]\)\s*/, '').trim();
    }

    function renderPart6Blank(blank, qid) {
        if (!blank) return;
        const userAns = state.answers[qid];
        const nextTxt = (blank.nextSibling && blank.nextSibling.nodeValue) ? blank.nextSibling.nodeValue : '';
        const stripDupDot = txt => (nextTxt.startsWith('.') && txt.endsWith('.')) ? txt.slice(0, -1) : txt;

        blank.classList.remove('is-answered', 'is-correct', 'is-wrong');

        if (cbtState.phase === 'review') {
            const q = getQuestionById(qid);
            const correctAns = q ? q.answer : '';
            const correctText = stripDupDot(getCleanOptionText(qid, correctAns) || `(${correctAns})`);
            if (userAns && userAns === correctAns) {
                blank.classList.add('is-correct');
                blank.innerHTML = `<span class="cbt-blank-num">${qid} ✓</span><span class="cbt-blank-fill">${escapeHtml(correctText)}</span>`;
            } else {
                blank.classList.add('is-wrong');
                const badge = userAns ? `${qid} ✗ ${userAns}→${correctAns}` : `${qid} → ${correctAns}`;
                blank.innerHTML = `<span class="cbt-blank-num">${badge}</span><span class="cbt-blank-fill">${escapeHtml(correctText)}</span>`;
            }
        } else if (userAns) {
            const chosenText = stripDupDot(getCleanOptionText(qid, userAns) || `(${userAns})`);
            blank.classList.add('is-answered');
            blank.innerHTML = `<span class="cbt-blank-num">${qid}</span><span class="cbt-blank-fill">${escapeHtml(chosenText)}</span>`;
        } else {
            blank.innerHTML = `<span class="cbt-blank-num">${qid}</span><span class="cbt-blank-slot">&nbsp;</span>`;
        }
    }

    function selectCbtOption(qid, letter) {
        if (cbtState.phase === 'review') return;
        state.answers[qid] = letter;

        // Update buttons on this question card
        const card = document.getElementById(`cbt-qcard-${qid}`);
        if (card) {
            card.querySelectorAll('.cbt-opt-btn').forEach(btn => {
                btn.classList.toggle('selected', btn.dataset.opt === letter);
            });
        }
        // Fill Part 6 blank slot in left passage with chosen word/sentence
        const blank = document.querySelector(`.cbt-blank[data-qid="${qid}"]`);
        if (blank) {
            renderPart6Blank(blank, qid);
        }
        // Fill Part 5 inline blank with selected option word
        const p5Blank = document.getElementById(`cbt-p5-blank-${qid}`);
        if (p5Blank) {
            const cleanOpt = getCleanOptionText(qid, letter);
            p5Blank.textContent = cleanOpt || `(${letter})`;
            p5Blank.classList.add('is-filled');
        }

        updateSubmitCount();
        if (cbtState.navOpen) renderNavDrawer();
        if (window.saveExamDraft) window.saveExamDraft();
    }

    function toggleFlag(qid) {
        if (cbtState.flags[qid]) delete cbtState.flags[qid];
        else cbtState.flags[qid] = true;

        const btn = document.getElementById(`cbt-flag-${qid}`);
        const card = document.getElementById(`cbt-qcard-${qid}`);
        const isFlagged = !!cbtState.flags[qid];
        if (btn) {
            btn.classList.toggle('flagged', isFlagged);
            btn.textContent = isFlagged ? '🚩 Đã cắm cờ' : '🏳️ Cắm cờ';
        }
        if (card) card.classList.toggle('is-flagged', isFlagged);
        if (cbtState.navOpen) renderNavDrawer();
        if (window.saveExamDraft) window.saveExamDraft();
    }

    function replayListeningSegment(startSec, endSec) {
        if (!audio) return;
        if (!audio.paused && cbtState.replayStopAt === endSec) {
            audio.pause();
            cbtState.replayStopAt = null;
            updateReplayBtnState(false);
            return;
        }
        audio.volume = cbtState.volume;
        audio.currentTime = startSec;
        cbtState.replayStopAt = endSec;
        audio.play().then(() => updateReplayBtnState(true)).catch(() => {});
    }

    function updateReplayBtnState(isPlaying) {
        const btn = document.getElementById('cbt-replay-btn');
        if (btn) {
            btn.textContent = isPlaying ? '⏸ Tạm dừng Audio' : '▶ Nghe lại đoạn này';
        }
    }

    function buildQuestionCardHtml(qid, hideOptionsText) {
        const q = getQuestionById(qid);
        if (!q) return '';
        const isReview = cbtState.phase === 'review';
        const userAns = state.answers[qid];
        const correctAns = q.answer;
        const isFlagged = !!cbtState.flags[qid];
        const letters = q.part === 2 ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'];

        let statusTag = '';
        if (isReview) {
            if (!userAns) statusTag = `<span class="rev-status-badge skipped">⬜ Bỏ trống • Đúng: ${correctAns}</span>`;
            else if (userAns === correctAns) statusTag = `<span class="rev-status-badge correct">✓ Chính xác (${userAns})</span>`;
            else statusTag = `<span class="rev-status-badge wrong">✗ Sai (Chọn ${userAns} • Đúng ${correctAns})</span>`;
        }

        // Format question text (for Part 5 highlight the ------- blank cleanly with single underline; show Part 2 spoken question in Review Mode)
        let qTextHtml = '';
        if ((!hideOptionsText || isReview) && q.questionText) {
            if (q.part === 5) {
                let filledHtml = '&nbsp;';
                let filledCls = '';
                if (userAns) {
                    const ansIdx = ['A', 'B', 'C', 'D'].indexOf(userAns);
                    const rawChosen = (q.options && ansIdx >= 0 && q.options[ansIdx]) ? q.options[ansIdx] : '';
                    const cleanChosen = rawChosen.replace(/^\([A-D]\)\s*/, '').trim();
                    filledHtml = escapeHtml(cleanChosen || `(${userAns})`);
                    filledCls = ' is-filled';
                }
                qTextHtml = `<div class="cbt-q-text">${escapeHtml(q.questionText).replace(/[-_]{4,}/g, `<span class="cbt-q-blank-inline${filledCls}" id="cbt-p5-blank-${qid}">${filledHtml}</span>`)}</div>`;
            } else if (q.part !== 6) {
                qTextHtml = `<div class="cbt-q-text">${escapeHtml(q.questionText)}</div>`;
            }
        }

        const optsHtml = letters.map((letter, idx) => {
            const rawOpt = (q.options && q.options[idx]) ? q.options[idx] : '';
            const cleanOpt = rawOpt.replace(/^\([A-D]\)\s*/, '');
            const displayText = (hideOptionsText && !isReview)
                ? `Phương án ${letter}`
                : escapeHtml(cleanOpt || `Phương án ${letter}`);

            let cls = 'cbt-opt-btn';
            if (isReview) {
                if (letter === correctAns) cls += ' rev-correct';
                else if (letter === userAns && userAns !== correctAns) cls += ' rev-wrong';
            } else if (userAns === letter) {
                cls += ' selected';
            }

            return `
                <button type="button" class="${cls}" data-opt="${letter}" ${isReview ? 'disabled' : `onclick="window.CBT.selectOption(${qid}, '${letter}')"`}>
                    <span class="cbt-opt-letter">${letter}</span>
                    <span>${displayText}</span>
                </button>
            `;
        }).join('');

        // Detailed Explanation in Review Mode
        let reviewExpHtml = '';
        if (isReview && q.explanation) {
            reviewExpHtml = `
                <div class="cbt-rev-exp-wrap">
                    <div class="rev-section exp-box">
                        <div class="rev-section-title exp-title">💡 Giải thích đáp án chi tiết (Câu ${qid})</div>
                        <div class="rev-explanation-text">${formatExplanationHtml(q.explanation, correctAns)}</div>
                    </div>
                </div>
            `;
        }

        return `
            <div class="cbt-q-card ${isFlagged ? 'is-flagged' : ''}" id="cbt-qcard-${qid}">
                <div class="cbt-q-head">
                    <span class="cbt-q-num-badge">Câu ${qid}</span>
                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                        ${statusTag}
                        ${(!isReview && cbtState.phase === 'reading') ? `
                            <button type="button" class="cbt-flag-btn ${isFlagged ? 'flagged' : ''}" id="cbt-flag-${qid}" onclick="window.CBT.toggleFlag(${qid})">
                                ${isFlagged ? '🚩 Đã cắm cờ' : '🏳️ Cắm cờ'}
                            </button>
                        ` : ''}
                    </div>
                </div>
                ${qTextHtml}
                <div class="cbt-opt-list">${optsHtml}</div>
                ${reviewExpHtml}
            </div>
        `;
    }

    function buildListeningReviewExtras(screen) {
        if (cbtState.phase !== 'review' || screen.section !== 'listening' || !screen.questionIds.length) return '';
        const firstQ = getQuestionById(screen.questionIds[0]);
        if (!firstQ) return '';

        const hasTr = firstQ.transcript && firstQ.transcript.trim();
        const hasVi = firstQ.transcriptVi && firstQ.transcriptVi.trim();
        const qLabel = screen.questionIds.length > 1
            ? `Câu ${screen.questionIds[0]}–${screen.questionIds[screen.questionIds.length - 1]}`
            : `Câu ${screen.questionIds[0]}`;

        return `
            <div class="cbt-rev-audio-bar">
                <span style="font-size:13.5px; font-weight:700; color:#4338ca;">🎧 Audio ${qLabel} (${formatMinSec(screen.start)} – ${formatMinSec(screen.end)})</span>
                <button type="button" id="cbt-replay-btn" class="cbt-replay-btn" onclick="window.CBT.replaySegment(${screen.start}, ${screen.end})">
                    ▶ Nghe lại đoạn này
                </button>
            </div>
            ${hasTr ? `
                <div class="rev-section transcript-box" style="margin-bottom:14px;">
                    <div class="rev-section-title tr-title">🎧 Transcript Listening (${qLabel})</div>
                    <div class="rev-transcript-grid">
                        <div class="rev-transcript-col">
                            <div class="rev-transcript-lang">English (Nguyên văn)</div>
                            <div class="rev-transcript-text">${formatTranscriptHtml(firstQ.transcript)}</div>
                        </div>
                        ${hasVi ? `
                            <div class="rev-transcript-col">
                                <div class="rev-transcript-lang">Tiếng Việt (Dịch nghĩa)</div>
                                <div class="rev-transcript-text vi">${formatTranscriptHtml(firstQ.transcriptVi)}</div>
                            </div>
                        ` : ''}
                    </div>
                </div>
            ` : ''}
        `;
    }

    function renderCurrentScreen() {
        const screen = cbtState.screens[cbtState.screenIdx];
        if (!screen) return;
        const cbtData = getCbtData();
        const stage = document.getElementById('cbt-stage-content');
        const partPill = document.getElementById('cbt-part-pill');
        if (!stage) return;

        // Update top pill
        if (partPill) {
            if (screen.type === 'direction') {
                partPill.textContent = `PART ${screen.part} • DIRECTIONS`;
            } else {
                const qRange = screen.questionIds.length > 1
                    ? `Câu ${screen.questionIds[0]}–${screen.questionIds[screen.questionIds.length - 1]}`
                    : `Câu ${screen.questionIds[0]}`;
                partPill.textContent = `PART ${screen.part} • ${qRange}`;
            }
        }

        const revExtras = buildListeningReviewExtras(screen);
        let html = '';

        if (screen.type === 'direction') {
            const d = screen.direction;
            const exImg = (d.showExample && cbtData && cbtData.part1ExampleImage)
                ? `<div class="cbt-dir-example">
                        <img src="${cbtData.part1ExampleImage}" alt="Part 1 Example">
                        <div class="cbt-dir-example-caption">Example: Statement (C), "They're sitting at a table," is the best description of the picture.</div>
                   </div>`
                : '';
            html = `
                <div class="cbt-stage-scroll">
                    <div class="cbt-directions-card cat-frame-card">
                        <span class="cbt-dir-badge">${d.badge}</span>
                        <h3 class="cbt-dir-title">${d.title}</h3>
                        <p class="cbt-dir-text">${d.text}</p>
                        <p class="cbt-dir-text" style="color:#4361ee; font-size:14px;"><em>🇻🇳 ${d.vi}</em></p>
                        ${exImg}
                        ${cbtState.phase === 'listening' ? '<div class="cbt-audio-wave">🎧 Đang đọc hướng dẫn... Màn hình sẽ tự động chuyển sang câu hỏi tiếp theo.</div>' : ''}
                    </div>
                </div>
            `;
        } else if (screen.type === 'part1') {
            const qid = screen.questionIds[0];
            html = `
                <div class="cbt-stage-scroll">
                    <div style="max-width:1240px; width:100%;">
                        ${revExtras}
                        <div class="cbt-part1-layout">
                            <div class="cbt-photo-frame">
                                <img src="${screen.image}" alt="Question ${qid}">
                            </div>
                            <div>
                                ${buildQuestionCardHtml(qid, true)}
                            </div>
                        </div>
                    </div>
                </div>
            `;
        } else if (screen.type === 'part2') {
            const qid = screen.questionIds[0];
            html = `
                <div class="cbt-stage-scroll">
                    <div style="max-width:920px; width:100%;">
                        ${revExtras}
                        <div class="cbt-part2-card cat-frame-card" style="margin-left:auto; margin-right:auto; max-width:100%;">
                            <div class="cbt-part2-prompt">
                                ${cbtState.phase === 'review' ? '🎧 Xem lại câu hỏi &amp; đáp án Part 2' : '🎧 Lắng nghe câu hỏi và chọn câu phản hồi đúng nhất (A, B hoặc C)'}
                            </div>
                            ${buildQuestionCardHtml(qid, true)}
                        </div>
                    </div>
                </div>
            `;
        } else if (screen.type === 'lc_group') {
            const cardsHtml = screen.questionIds.map(id => buildQuestionCardHtml(id, false)).join('');
            html = `
                <div class="cbt-stage-scroll">
                    <div class="cbt-single-col">
                        <div class="cbt-passage-instruction">
                            🎧 Questions ${screen.questionIds[0]}–${screen.questionIds[screen.questionIds.length - 1]} refer to the following ${screen.part === 3 ? 'conversation' : 'talk'}.
                        </div>
                        ${revExtras}
                        ${cardsHtml}
                    </div>
                </div>
            `;
        } else if (screen.type === 'lc_graphic') {
            const cardsHtml = screen.questionIds.map(id => buildQuestionCardHtml(id, false)).join('');
            html = `
                <div class="cbt-split-wrap">
                    <div class="cbt-split-left">
                        <div class="cbt-passage-instruction">
                            🖼️ Questions ${screen.questionIds[0]}–${screen.questionIds[screen.questionIds.length - 1]} refer to the following ${screen.part === 3 ? 'conversation' : 'talk'} and graphic.
                        </div>
                        <div class="cbt-photo-frame">
                            <img src="${screen.image}" alt="Graphic ${screen.questionIds[0]}-${screen.questionIds[screen.questionIds.length - 1]}">
                        </div>
                        <div style="margin-top:14px;">${revExtras}</div>
                    </div>
                    <div class="cbt-split-right">
                        ${cardsHtml}
                    </div>
                </div>
            `;
        } else if (screen.type === 'part5') {
            const qid = screen.questionIds[0];
            html = `
                <div class="cbt-stage-scroll">
                    <div class="cbt-single-col cbt-part5-col">
                        <div class="cbt-passage-instruction">
                            📖 Part 5: Incomplete Sentences — Chọn đáp án phù hợp nhất để hoàn thành câu.
                        </div>
                        ${buildQuestionCardHtml(qid, false)}
                    </div>
                </div>
            `;
        } else if (screen.type === 'part6' || screen.type === 'part7') {
            const grp = screen.passageGroup;
            const docs = grp.documents || [];
            const docTabsHtml = docs.length > 1
                ? `<div class="cbt-doc-tabs">
                        ${docs.map((doc, idx) => `
                            <button type="button" class="cbt-doc-tab ${idx === 0 ? 'active' : ''}" onclick="window.CBT.scrollToDoc(${idx})">
                                📄 ${escapeHtml(doc.label)}
                            </button>
                        `).join('')}
                   </div>`
                : '';

            const docsHtml = docs.map((doc, idx) => `
                <div class="cbt-doc-card" id="cbt-doc-${idx}">
                    <span class="cbt-doc-label">${escapeHtml(doc.label)}</span>
                    ${doc.html}
                </div>
            `).join('');

            const cardsHtml = screen.questionIds.map(id => buildQuestionCardHtml(id, false)).join('');
            html = `
                <div class="cbt-split-wrap">
                    <div class="cbt-split-left" id="cbt-passage-pane">
                        <div class="cbt-passage-instruction">📖 ${escapeHtml(grp.instruction)}</div>
                        ${docTabsHtml}
                        ${docsHtml}
                    </div>
                    <div class="cbt-split-right">
                        ${cardsHtml}
                    </div>
                </div>
            `;
        }

        stage.innerHTML = html;

        // Render Part 6 blank slots (number badge + visible underline space, or filled answer)
        if (screen.type === 'part6') {
            screen.questionIds.forEach(qid => {
                const blank = stage.querySelector(`.cbt-blank[data-qid="${qid}"]`);
                if (blank) {
                    renderPart6Blank(blank, qid);
                    blank.addEventListener('click', () => {
                        const card = document.getElementById(`cbt-qcard-${qid}`);
                        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    });
                }
            });
        }

        renderBottomBar();
        if (cbtState.navOpen) renderNavDrawer();
    }

    function scrollToDoc(idx) {
        const el = document.getElementById(`cbt-doc-${idx}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        document.querySelectorAll('.cbt-doc-tab').forEach((btn, i) => {
            btn.classList.toggle('active', i === idx);
        });
    }

    function renderBottomBar() {
        const bar = document.getElementById('cbt-bottombar');
        if (!bar) return;

        const screen = cbtState.screens[cbtState.screenIdx];
        const canNav = canFreeNavigateScreen(screen);

        if (!canNav) {
            // Authentic IIG Listening Lock Bar (live progress bar, no manual jump)
            const cur = audio ? audio.currentTime : 0;
            const dur = (audio && audio.duration) ? audio.duration : 2675;
            const pct = Math.min(100, (cur / dur) * 100);
            bar.innerHTML = `
                <span style="font-size:13px; font-weight:700; color:#be185d;">🎧 Chế độ thi máy IIG — Màn hình tự chuyển theo Audio</span>
                <div class="cbt-audio-progress-wrap">
                    <div class="cbt-audio-bar-track">
                        <div class="cbt-audio-bar-fill" id="cbt-audio-bar-fill" style="width:${pct}%"></div>
                    </div>
                    <span id="cbt-audio-time-txt">${formatMinSec(cur)} / ${formatMinSec(dur)}</span>
                </div>
            `;
            return;
        }

        // Free navigation (Reading, Review, or Teacher preview)
        let prevIdx = cbtState.screenIdx - 1;
        let nextIdx = cbtState.screenIdx + 1;
        const canPrev = prevIdx >= 0 && canFreeNavigateScreen(cbtState.screens[prevIdx]);
        const canNext = nextIdx < cbtState.screens.length && canFreeNavigateScreen(cbtState.screens[nextIdx]);

        const sectionScreens = cbtState.phase === 'reading'
            ? cbtState.screens.filter(s => s.section === 'reading')
            : cbtState.screens;
        const curPos = sectionScreens.indexOf(screen) + 1;

        bar.innerHTML = `
            <button type="button" class="cbt-nav-btn" ${canPrev ? 'onclick="window.CBT.nav(-1)"' : 'disabled'}>
                ◀ Màn hình trước
            </button>
            <span style="font-size:13.5px; font-weight:700; color:#64748b;">
                Màn hình ${curPos} / ${sectionScreens.length}
            </span>
            <button type="button" class="cbt-nav-btn primary" ${canNext ? 'onclick="window.CBT.nav(1)"' : 'disabled'}>
                Màn hình tiếp theo ▶
            </button>
        `;
    }

    function setNavFilter(filter) {
        cbtState.navFilter = filter;
        renderNavDrawer();
    }

    function renderNavDrawer() {
        const legendEl = document.getElementById('cbt-nav-legend');
        const filtersEl = document.getElementById('cbt-nav-filters');
        const gridEl = document.getElementById('cbt-nav-grid-scroll');
        if (!legendEl || !filtersEl || !gridEl) return;

        const isReview = cbtState.phase === 'review';
        if (isReview) {
            legendEl.innerHTML = '<span>🟩 Đúng</span><span>🟥 Sai</span><span>🟨 Bỏ trống</span>';
            filtersEl.innerHTML = `
                <button type="button" class="rev-filter-btn ${cbtState.navFilter === 'all' ? 'active' : ''}" onclick="window.CBT.setNavFilter('all')">Tất cả</button>
                <button type="button" class="rev-filter-btn ${cbtState.navFilter === 'wrong' ? 'active' : ''}" onclick="window.CBT.setNavFilter('wrong')">❌ Sai</button>
                <button type="button" class="rev-filter-btn ${cbtState.navFilter === 'skipped' ? 'active' : ''}" onclick="window.CBT.setNavFilter('skipped')">⬜ Bỏ trống</button>
            `;
        } else {
            legendEl.innerHTML = '<span>🟦 Đã làm</span><span>⬜ Chưa làm</span><span>🚩 Cắm cờ</span>';
            filtersEl.innerHTML = `
                <button type="button" class="rev-filter-btn ${cbtState.navFilter === 'all' ? 'active' : ''}" onclick="window.CBT.setNavFilter('all')">Tất cả</button>
                <button type="button" class="rev-filter-btn ${cbtState.navFilter === 'unanswered' ? 'active' : ''}" onclick="window.CBT.setNavFilter('unanswered')">⬜ Chưa làm</button>
                <button type="button" class="rev-filter-btn ${cbtState.navFilter === 'flagged' ? 'active' : ''}" onclick="window.CBT.setNavFilter('flagged')">🚩 Cắm cờ</button>
            `;
        }

        const currentScreen = cbtState.screens[cbtState.screenIdx];
        const currentIds = new Set((currentScreen && currentScreen.questionIds) || []);

        const parts = [
            { name: 'Part 1 (1–6)', start: 1, end: 6, section: 'listening' },
            { name: 'Part 2 (7–31)', start: 7, end: 31, section: 'listening' },
            { name: 'Part 3 (32–70)', start: 32, end: 70, section: 'listening' },
            { name: 'Part 4 (71–100)', start: 71, end: 100, section: 'listening' },
            { name: 'Part 5 (101–130)', start: 101, end: 130, section: 'reading' },
            { name: 'Part 6 (131–146)', start: 131, end: 146, section: 'reading' },
            { name: 'Part 7 (147–200)', start: 147, end: 200, section: 'reading' }
        ];

        let html = '';
        parts.forEach(p => {
            if (cbtState.mode !== 'full' && p.section !== cbtState.mode) return;
            const locked = !isReview && !state.isTeacher && (p.section !== cbtState.phase || p.section === 'listening');

            html += `<div class="cbt-nav-part-label">${p.name}${locked ? ' 🔒' : ''}</div><div class="cbt-nav-grid">`;
            for (let id = p.start; id <= p.end; id++) {
                const ans = state.answers[id];
                const flagged = !!cbtState.flags[id];
                const q = getQuestionById(id);

                let cls = 'cbt-nav-cell';
                if (currentIds.has(id)) cls += ' current';
                if (locked) cls += ' is-locked';

                let hidden = false;
                if (isReview) {
                    if (!ans) {
                        cls += ' rev-skip';
                        if (cbtState.navFilter === 'wrong') hidden = true;
                    } else if (q && ans === q.answer) {
                        cls += ' rev-ok';
                        if (cbtState.navFilter === 'wrong' || cbtState.navFilter === 'skipped') hidden = true;
                    } else {
                        cls += ' rev-bad';
                        if (cbtState.navFilter === 'skipped') hidden = true;
                    }
                } else {
                    if (ans) cls += ' answered';
                    if (flagged) cls += ' flagged';
                    if (cbtState.navFilter === 'unanswered' && ans) hidden = true;
                    if (cbtState.navFilter === 'flagged' && !flagged) hidden = true;
                }
                if (hidden) cls += ' is-hidden';

                html += `<button type="button" class="${cls}" ${locked ? 'disabled' : `onclick="window.CBT.jumpTo(${id})"`}>${id}</button>`;
            }
            html += '</div>';
        });

        gridEl.innerHTML = html;
    }

    // Public API attached to window.CBT
    window.CBT = {
        canUse(testId) {
            return !!(window.CBT_DATA && window.CBT_DATA[testId]);
        },
        isActive() {
            return cbtState.active;
        },
        start(testId, mode) {
            const cbtData = window.CBT_DATA && window.CBT_DATA[testId];
            if (!cbtData) return false;

            cbtState.active = true;
            cbtState.testId = testId;
            cbtState.mode = mode;
            cbtState.flags = {};
            cbtState.navOpen = false;
            cbtState.navFilter = 'all';
            cbtState.replayStopAt = null;
            cbtState.screens = buildScreens(cbtData, mode);

            // Show #cbt-section, hide PDF & legacy right bubble sidebar
            document.getElementById('home-section').classList.remove('active');
            const lobbySec = document.getElementById('test-lobby-section');
            if (lobbySec) lobbySec.classList.remove('active');
            document.getElementById('pdf-section').classList.remove('active');
            document.querySelector('.split-right').style.display = 'none';

            const cbtSec = document.getElementById('cbt-section');
            if (cbtSec) cbtSec.classList.add('active');

            if (mode === 'listening' || mode === 'full') {
                cbtState.phase = 'soundcheck';
                // Display initial Listening timer 45:00 (pauses until Sound Check -> Start!)
                clearInterval(state.timerInterval);
                state.timeLeft = 45 * 60;
                timerDisplay.classList.remove('warning');
                timerDisplay.textContent = formatTimeRemaining(state.timeLeft);
                renderSoundCheck();
            } else {
                // Reading only: jump straight into 75m Reading CBT
                cbtState.phase = 'reading';
                cbtState.screenIdx = 0;
                clearInterval(state.timerInterval);
                state.timeLeft = 75 * 60;
                timerDisplay.classList.remove('warning');
                timerDisplay.textContent = formatTimeRemaining(state.timeLeft);
                startCbtTimer();
                renderCbtShell();
                renderCurrentScreen();
            }
            if (window.saveExamDraft) window.saveExamDraft();
            return true;
        },
        getSnapshot() {
            if (!cbtState.active) return null;
            return {
                phase: cbtState.phase,
                screenIdx: cbtState.screenIdx,
                flags: { ...cbtState.flags },
                audioTime: (audio && cbtState.phase === 'listening') ? Number(audio.currentTime || 0) : 0
            };
        },
        restore(draft) {
            const cbtData = window.CBT_DATA && draft && window.CBT_DATA[draft.testId];
            if (!cbtData) return false;

            cbtState.active = true;
            cbtState.testId = draft.testId;
            cbtState.mode = draft.testMode;
            cbtState.flags = (draft.cbt && draft.cbt.flags) ? { ...draft.cbt.flags } : {};
            cbtState.navOpen = false;
            cbtState.navFilter = 'all';
            cbtState.replayStopAt = null;
            cbtState.screens = buildScreens(cbtData, draft.testMode);

            const savedPhase = (draft.cbt && draft.cbt.phase) || (draft.testMode === 'reading' ? 'reading' : 'soundcheck');
            const savedIdx = (draft.cbt && typeof draft.cbt.screenIdx === 'number') ? draft.cbt.screenIdx : 0;
            cbtState.screenIdx = Math.max(0, Math.min(cbtState.screens.length - 1, savedIdx));

            document.getElementById('home-section').classList.remove('active');
            const lobbySec = document.getElementById('test-lobby-section');
            if (lobbySec) lobbySec.classList.remove('active');
            document.getElementById('pdf-section').classList.remove('active');
            document.querySelector('.split-right').style.display = 'none';

            const cbtSec = document.getElementById('cbt-section');
            if (cbtSec) cbtSec.classList.add('active');

            clearInterval(state.timerInterval);
            state.timeLeft = Math.max(15, Number(draft.timeLeft) || (savedPhase === 'reading' ? 75 * 60 : 45 * 60));
            timerDisplay.classList.remove('warning');
            if (state.timeLeft <= 300) timerDisplay.classList.add('warning');
            timerDisplay.textContent = formatTimeRemaining(state.timeLeft);

            if (savedPhase === 'soundcheck') {
                cbtState.phase = 'soundcheck';
                renderSoundCheck();
            } else if (savedPhase === 'listening') {
                cbtState.phase = 'listening';
                startCbtTimer();
                renderCbtShell();
                renderCurrentScreen();

                if (audio) {
                    const sc = cbtState.screens[cbtState.screenIdx];
                    const targetTime = Math.max(0, Number(draft.cbt && draft.cbt.audioTime) || (sc && sc.start) || 0);
                    attachListeningAudioSync();
                    const seekAndPlay = () => {
                        try { audio.currentTime = targetTime; } catch (_) {}
                        audio.play().catch(() => {
                            const resumeBtn = document.getElementById('cbt-btn-resume-audio');
                            if (resumeBtn) {
                                resumeBtn.style.display = 'inline-flex';
                                resumeBtn.textContent = `▶ Tiếp tục Audio (${formatMinSec(targetTime)})`;
                            }
                        });
                    };
                    if (audio.readyState >= 1) {
                        seekAndPlay();
                    } else {
                        audio.addEventListener('loadedmetadata', seekAndPlay, { once: true });
                        audio.load();
                    }
                }
            } else {
                cbtState.phase = 'reading';
                if (cbtState.screens[cbtState.screenIdx] && cbtState.screens[cbtState.screenIdx].section !== 'reading') {
                    const firstR = cbtState.screens.findIndex(s => s.section === 'reading');
                    cbtState.screenIdx = firstR >= 0 ? firstR : 0;
                }
                startCbtTimer();
                renderCbtShell();
                renderCurrentScreen();
            }

            updateSubmitCount();
            if (window.saveExamDraft) window.saveExamDraft();
            return true;
        },
        enterReviewMode() {
            if (!cbtState.active) return;
            cbtState.phase = 'review';
            cbtState.navFilter = 'all';
            cbtState.replayStopAt = null;
            if (audio) {
                audio.pause();
                // Keep timeupdate listener only for replay auto-stop
                detachAudioListeners();
                cbtState.audioSyncHandler = () => {
                    if (cbtState.replayStopAt !== null && audio.currentTime >= cbtState.replayStopAt) {
                        audio.pause();
                        cbtState.replayStopAt = null;
                        updateReplayBtnState(false);
                    }
                };
                audio.addEventListener('timeupdate', cbtState.audioSyncHandler);
            }

            // Skip past initial Directions screen straight to first question (Q1 or Q101)
            const firstQScreen = cbtState.screens.findIndex(s => s.questionIds && s.questionIds.length > 0);
            cbtState.screenIdx = firstQScreen >= 0 ? firstQScreen : 0;

            renderCbtShell();
            renderCurrentScreen();
        },
        openReviewForRecord(testId, mode, reviewHeaderNote) {
            const cbtData = window.CBT_DATA && window.CBT_DATA[testId];
            if (!cbtData) return false;

            detachAudioListeners();
            cbtState.active = true;
            cbtState.testId = testId;
            cbtState.mode = mode;
            cbtState.flags = {};
            cbtState.navOpen = window.innerWidth > 960;
            cbtState.navFilter = 'all';
            cbtState.replayStopAt = null;
            cbtState.reviewHeaderNote = reviewHeaderNote || '';
            cbtState.screens = buildScreens(cbtData, mode);

            document.getElementById('home-section').classList.remove('active');
            const lobbySec = document.getElementById('test-lobby-section');
            if (lobbySec) lobbySec.classList.remove('active');
            document.getElementById('pdf-section').classList.remove('active');
            document.querySelector('.split-right').style.display = 'none';

            const cbtSec = document.getElementById('cbt-section');
            if (cbtSec) cbtSec.classList.add('active');

            this.enterReviewMode();
            return true;
        },
        stop() {
            detachAudioListeners();
            cbtState.active = false;
            cbtState.phase = null;
            cbtState.screens = [];
            cbtState.flags = {};
            cbtState.navOpen = false;
            cbtState.replayStopAt = null;
            cbtState.reviewHeaderNote = '';
            const cbtSec = document.getElementById('cbt-section');
            if (cbtSec) {
                cbtSec.classList.remove('active');
                cbtSec.innerHTML = '';
            }
        },
        selectOption: selectCbtOption,
        toggleFlag: toggleFlag,
        jumpTo: jumpToQuestionId,
        nav: navigateScreen,
        scrollToDoc: scrollToDoc,
        setNavFilter: setNavFilter,
        replaySegment: replayListeningSegment
    };
})();
