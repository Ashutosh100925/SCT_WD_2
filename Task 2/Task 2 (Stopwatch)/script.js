document.addEventListener('DOMContentLoaded', () => {
    // --- DOM Elements ---
    const timeElements = {
        hours: document.getElementById('hours'),
        minutes: document.getElementById('minutes'),
        seconds: document.getElementById('seconds'),
        milliseconds: document.getElementById('milliseconds')
    };
    
    const buttons = {
        start: document.getElementById('start-btn'),
        lap: document.getElementById('lap-btn'),
        reset: document.getElementById('reset-btn'),
        themeToggle: document.getElementById('theme-toggle')
    };

    const icons = {
        play: document.querySelector('.icon-play'),
        pause: document.querySelector('.icon-pause'),
        sun: document.getElementById('sun-icon'),
        moon: document.getElementById('moon-icon')
    };

    const startText = document.getElementById('start-text');
    const ringProgress = document.querySelector('.ring-progress');
    const lapsContainer = document.getElementById('laps-container');
    const lapCountElement = document.querySelector('.lap-count');
    const timerCard = document.querySelector('.timer-card');

    // --- State Variables ---
    let startTime = 0;
    let elapsedTime = 0;
    let timerInterval = null;
    let isRunning = false;
    let laps = [];
    let animationFrameId;

    // --- Audio Context for subtle clicks ---
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    let audioCtx;

    function initAudio() {
        if (!audioCtx) {
            audioCtx = new AudioContext();
        }
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
    }

    function playClickSound(type = 'click') {
        if (!audioCtx) return;
        
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        if (type === 'start') {
            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(600, audioCtx.currentTime);
            oscillator.frequency.exponentialRampToValueAtTime(800, audioCtx.currentTime + 0.1);
        } else if (type === 'pause') {
            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(800, audioCtx.currentTime);
            oscillator.frequency.exponentialRampToValueAtTime(400, audioCtx.currentTime + 0.1);
        } else {
            // normal click (lap/reset)
            oscillator.type = 'triangle';
            oscillator.frequency.setValueAtTime(400, audioCtx.currentTime);
            oscillator.frequency.exponentialRampToValueAtTime(200, audioCtx.currentTime + 0.1);
        }
        
        gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
        
        oscillator.start();
        oscillator.stop(audioCtx.currentTime + 0.1);
    }

    // --- Core Timer Logic ---
    function formatTime(time) {
        const date = new Date(time);
        const h = Math.floor(time / 3600000).toString().padStart(2, '0');
        const m = date.getUTCMinutes().toString().padStart(2, '0');
        const s = date.getUTCSeconds().toString().padStart(2, '0');
        const ms = date.getUTCMilliseconds().toString().padStart(3, '0');
        return { h, m, s, ms };
    }

    function updateDisplay(time) {
        const { h, m, s, ms } = formatTime(time);
        timeElements.hours.textContent = h;
        timeElements.minutes.textContent = m;
        timeElements.seconds.textContent = s;
        timeElements.milliseconds.textContent = ms;

        // Update Ring (1 minute cycle)
        const secondsInCycle = (time % 60000) / 60000;
        const circumference = 1005; // 2 * PI * 160
        const offset = circumference - (secondsInCycle * circumference);
        ringProgress.style.strokeDashoffset = offset;
    }

    function timerLoop() {
        const now = performance.now();
        const currentElapsed = elapsedTime + (now - startTime);
        updateDisplay(currentElapsed);
        animationFrameId = requestAnimationFrame(timerLoop);
    }

    // --- Controls ---
    function toggleTimer() {
        initAudio();
        if (isRunning) {
            // Pause
            isRunning = false;
            elapsedTime += performance.now() - startTime;
            cancelAnimationFrame(animationFrameId);
            
            buttons.start.classList.remove('paused');
            icons.pause.classList.add('hidden');
            icons.play.classList.remove('hidden');
            startText.textContent = 'Resume';
            timerCard.classList.remove('running');
            
            playClickSound('pause');
        } else {
            // Start
            isRunning = true;
            startTime = performance.now();
            animationFrameId = requestAnimationFrame(timerLoop);
            
            buttons.start.classList.add('paused');
            icons.play.classList.add('hidden');
            icons.pause.classList.remove('hidden');
            startText.textContent = 'Pause';
            
            buttons.lap.disabled = false;
            buttons.reset.disabled = false;
            timerCard.classList.add('running');
            
            playClickSound('start');
        }
    }

    function resetTimer() {
        initAudio();
        playClickSound('click');
        
        isRunning = false;
        cancelAnimationFrame(animationFrameId);
        elapsedTime = 0;
        laps = [];
        
        updateDisplay(0);
        renderLaps();
        
        buttons.start.classList.remove('paused');
        icons.pause.classList.add('hidden');
        icons.play.classList.remove('hidden');
        startText.textContent = 'Start';
        
        buttons.lap.disabled = true;
        buttons.reset.disabled = true;
        timerCard.classList.remove('running');
        ringProgress.style.strokeDashoffset = 1005; // Reset ring
    }

    function recordLap() {
        initAudio();
        if (!isRunning) return;
        playClickSound('click');
        
        const now = performance.now();
        const currentTotal = elapsedTime + (now - startTime);
        
        const previousLapTotal = laps.length > 0 ? laps[0].totalTime : 0;
        const lapTime = currentTotal - previousLapTotal;
        
        laps.unshift({
            totalTime: currentTotal,
            lapTime: lapTime
        });
        
        renderLaps();
    }

    function renderLaps() {
        lapCountElement.textContent = `${laps.length} recorded`;
        
        if (laps.length === 0) {
            lapsContainer.innerHTML = `
                <div class="empty-state">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="12" cy="12" r="10"></circle>
                        <polyline points="12 6 12 12 16 14"></polyline>
                    </svg>
                    <p>No laps recorded yet</p>
                    <span class="hint">Press 'L' or tap Lap to record</span>
                </div>
            `;
            return;
        }

        lapsContainer.innerHTML = '';
        
        let minLapTime = Infinity;
        let maxLapTime = 0;
        let minIdx = -1, maxIdx = -1;

        if (laps.length > 1) {
            laps.forEach((lap, idx) => {
                if (lap.lapTime < minLapTime) { minLapTime = lap.lapTime; minIdx = idx; }
                if (lap.lapTime > maxLapTime) { maxLapTime = lap.lapTime; maxIdx = idx; }
            });
        }

        laps.forEach((lap, idx) => {
            const lapDiv = document.createElement('div');
            lapDiv.className = 'lap-item';
            
            if (laps.length > 1) {
                if (idx === minIdx) lapDiv.classList.add('fastest');
                if (idx === maxIdx) lapDiv.classList.add('slowest');
            }
            
            const totalFmt = formatTime(lap.totalTime);
            const lapFmt = formatTime(lap.lapTime);
            
            lapDiv.innerHTML = `
                <span class="lap-index">#${laps.length - idx}</span>
                <span class="lap-diff">+${lapFmt.m}:${lapFmt.s}.${lapFmt.ms.substring(0,2)}</span>
                <span class="lap-time">${totalFmt.h !== '00' ? totalFmt.h + ':' : ''}${totalFmt.m}:${totalFmt.s}.${totalFmt.ms.substring(0,2)}</span>
            `;
            
            // Stagger animation
            lapDiv.style.animationDelay = `${idx * 0.05}s`;
            
            lapsContainer.appendChild(lapDiv);
        });
    }

    // --- Theme Toggle ---
    function toggleTheme() {
        initAudio();
        playClickSound('click');
        
        const html = document.documentElement;
        if (html.getAttribute('data-theme') === 'dark') {
            html.setAttribute('data-theme', 'light');
            icons.moon.classList.remove('hidden');
            icons.sun.classList.add('hidden');
        } else {
            html.setAttribute('data-theme', 'dark');
            icons.sun.classList.remove('hidden');
            icons.moon.classList.add('hidden');
        }
    }

    // --- Event Listeners ---
    buttons.start.addEventListener('click', toggleTimer);
    buttons.reset.addEventListener('click', resetTimer);
    buttons.lap.addEventListener('click', recordLap);
    buttons.themeToggle.addEventListener('click', toggleTheme);

    // Keyboard Shortcuts
    document.addEventListener('keydown', (e) => {
        // Prevent default spacebar scrolling
        if (e.code === 'Space') {
            e.preventDefault();
            toggleTimer();
        } else if (e.code === 'KeyR' || e.key === 'r') {
            if (!buttons.reset.disabled) resetTimer();
        } else if (e.code === 'KeyL' || e.key === 'l') {
            if (!buttons.lap.disabled) recordLap();
        }
    });

    // Handle touch effects for mobile
    const allButtons = document.querySelectorAll('.control-btn, .icon-btn');
    allButtons.forEach(btn => {
        btn.addEventListener('touchstart', () => btn.style.transform = 'scale(0.92)');
        btn.addEventListener('touchend', () => btn.style.transform = '');
    });

    // Initialize display
    updateDisplay(0);
});
