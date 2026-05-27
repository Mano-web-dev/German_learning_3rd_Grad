
// I. Global State
let allLessons = [];
let currentLesson = null;
let practiceQueue = [];
let currentWordIndex = 0;
let currentStudyMode = 'arabic-to-german'; 
let globalAppMode = 'learning';

let stats = {
    firstTry: 0,
    incorrect: 0,
    usedShow: 0,
    correctWords: []
};

let isShowingCorrectWord = false;
let showTimeout = null;
const STORAGE_KEY = 'german_app_stats';

// II. Storage & Progress Logic
function getSavedStats() {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : { lessons: {} };
}

function saveLessonProgress(lessonId, firstTryCount, totalWords, masteredWordsList) {
    const data = getSavedStats();
    const sessionPercent = (firstTryCount / totalWords) * 100;
    
    if (!data.lessons[lessonId]) {
        data.lessons[lessonId] = { 
            mastered: false, 
            bestPercent: 0, 
            masteredWords: [], 
            lastSessionPercent: 0 
        };
    }
    
    const lessonData = data.lessons[lessonId];
    
    // Calculate improvement based on the last recorded session
    const improvement = sessionPercent - lessonData.lastSessionPercent;
    
    // Use a Set to ensure unique word tracking (Prevent double-counting)
    const currentMasteredSet = new Set(lessonData.masteredWords);
    masteredWordsList.forEach(word => currentMasteredSet.add(word));
    
    lessonData.masteredWords = Array.from(currentMasteredSet);
    lessonData.lastSessionPercent = sessionPercent;
    lessonData.bestPercent = Math.max(lessonData.bestPercent, sessionPercent);
    
    // Global Mastery Condition: Accurate count of unique mastered words vs total lesson words
    const lesson = allLessons.find(l => l.id === lessonId);
    let totalWordsInLesson = 0;
    if (lesson) {
        for (const category in lesson.categories) {
            totalWordsInLesson += lesson.categories[category].length;
        }
    }
    
    if (totalWordsInLesson > 0) {
        lessonData.mastered = (lessonData.masteredWords.length / totalWordsInLesson) >= 0.7;
    }
    
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return improvement;
}

function isLessonMastered(lessonId) {
    const data = getSavedStats();
    const lesson = allLessons.find(l => l.id === lessonId);
    if (!lesson) return false;

    let totalWordsInLesson = 0;
    for (const category in lesson.categories) {
        totalWordsInLesson += lesson.categories[category].length;
    }

    const masteredCount = data.lessons[lessonId]?.masteredWords.length || 0;
    return (masteredCount / totalWordsInLesson) >= 0.7;
}

// III. Navigation & UI
async function loadWords() {
    try {
        const response = await fetch('words.json');
        const data = await response.json();
        allLessons = data.lessons;
        showModeScreen();
    } catch (error) {
        console.error("Error loading words:", error);
        alert("حصلت مشكلة وأنا بحمل الكلمات!");
    }
}

function showModeScreen() {
    document.querySelectorAll('.card').forEach(card => card.classList.add('hidden'));
    document.getElementById('mode-screen').classList.remove('hidden');
}

function selectMode(mode) {
    globalAppMode = mode;
    document.getElementById('mode-screen').classList.add('hidden');
    document.getElementById('main-menu').classList.remove('hidden');
    document.getElementById('menu-title').innerText = mode === 'learning' ? 'مود التعليم 📚' : 'مود التسميع 🎯';
    renderLessons();
}

function showMainMenu() {
    document.querySelectorAll('.card').forEach(card => card.classList.add('hidden'));
    document.getElementById('main-menu').classList.remove('hidden');
    renderLessons();
}

function renderLessons() {
    const grid = document.getElementById('lessons-grid');
    grid.innerHTML = '';
    
    allLessons.forEach(lesson => {
        const mastered = isLessonMastered(lesson.id);
        const btn = document.createElement('button');
        
        // Tailwind classes for lesson buttons
        const baseClasses = "group bg-card-bg text-text-main border-2 p-6 rounded-[18px] cursor-pointer font-bold transition-all shadow-md flex flex-col items-center justify-center gap-3";
        const stateClasses = (globalAppMode === 'practice' && !mastered) 
            ? "opacity-60 grayscale cursor-not-allowed border-border-color" 
            : "hover:-translate-y-1 hover:border-primary hover:shadow-xl border-border-color";
        
        btn.className = `${baseClasses} ${stateClasses}`;
        
        let totalWordsInLesson = 0;
        for (const category in lesson.categories) {
            totalWordsInLesson += lesson.categories[category].length;
        }
        
        let label = lesson.title;
        if (globalAppMode === 'practice' && mastered) label += " ✅";
        else if (globalAppMode === 'practice' && !mastered) label = "🔒 مقفول";
        
        btn.innerHTML = `
            <span class="text-[1.2rem] text-primary group-hover:text-primary">${label}</span>
            <small class="text-[0.85rem] text-text-muted mt-1 block group-hover:text-text-main">إجمالي الكلمات: ${totalWordsInLesson}</small>
        `;
        
        btn.onclick = () => {
            if (globalAppMode === 'practice' && !mastered) {
                alert("الدرس ده لسه مقفول! لازم تتقن 70% من كلمات الدرس في مود التعليم الأول 📚");
                return;
            }
            selectLesson(lesson);
        };
        grid.appendChild(btn);
    });
}

function selectLesson(lesson) {
    currentLesson = lesson;
    document.getElementById('selected-lesson-title').innerText = lesson.title;
    
    let totalWordsInLesson = 0;
    for (const category in lesson.categories) {
        totalWordsInLesson += lesson.categories[category].length;
    }
    document.getElementById('total-lesson-words').innerText = totalWordsInLesson;
    
    showScreen('setup-screen');
}

function showScreen(screenId) {
    document.querySelectorAll('.card').forEach(card => card.classList.add('hidden'));
    document.getElementById(screenId).classList.remove('hidden');
}

// IV. Practice Core Logic
function startPractice() {
    const countInput = document.getElementById('word-count');
    let requestedCount = parseInt(countInput.value) || 5;
    currentStudyMode = document.getElementById('study-mode-select').value;
    
    // 1. Iterate through categories sequentially (The Core Change)
    practiceQueue = [];
    let wordsAdded = 0;

    for (const [category, words] of Object.entries(currentLesson.categories)) {
        // Shuffle words WITHIN this category only
        const shuffledCategoryWords = [...words].sort(() => 0.5 - Math.random());
        
        // Add them to the queue
        shuffledCategoryWords.forEach(wordObj => {
            practiceQueue.push({ ...wordObj, category: category });
        });
    }

    if (practiceQueue.length === 0) {
        alert("الدرس ده لسه فاضي يا زميكس!");
        return;
    }

    // Limit by requested count if it's less than the total, 
    // but still keeping the categorical order.
    requestedCount = Math.min(requestedCount, practiceQueue.length);
    practiceQueue = practiceQueue.slice(0, requestedCount);
    
    currentWordIndex = 0;
    stats = { firstTry: 0, incorrect: 0, usedShow: 0, correctWords: [] };
    
    showScreen('practice-screen');
    nextWord();
}

function nextWord() {
    if (currentWordIndex >= practiceQueue.length) {
        showResults();
        return;
    }

    const item = practiceQueue[currentWordIndex];
    const wordDisplay = document.getElementById('word-display');
    
    isShowingCorrectWord = false;
    if (showTimeout) clearTimeout(showTimeout);

    if (currentStudyMode === 'german-to-arabic') {
        wordDisplay.innerText = item.german;
    } else {
        wordDisplay.innerText = item.arabic;
    }
    
    document.getElementById('category-label').innerText = item.category.toUpperCase();
    document.getElementById('progress-text').innerText = `كلمة ${currentWordIndex + 1} من ${practiceQueue.length}`;
    
    const progress = (currentWordIndex / practiceQueue.length) * 100;
    document.getElementById('progress-bar').style.width = `${progress}%`;

    const inputField = document.getElementById('user-input');
    inputField.value = '';
    inputField.dataset.firstTry = "true"; 
    document.getElementById('feedback').innerText = '';
    inputField.focus();
}

function getEditDistance(a, b) {
    if (a.length === 0) return b.length;
    if (b.length === 0) return a.length;
    let matrix = [];
    for (let i = 0; i <= b.length; i++) matrix[i] = [i];
    for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
    for (let i = 1; i <= b.length; i++) {
        for (let j = 1; j <= a.length; j++) {
            if (b.charAt(i - 1) === a.charAt(j - 1)) matrix[i][j] = matrix[i - 1][j - 1];
            else matrix[i][j] = Math.min(matrix[i - 1][j - 1], matrix[i][j - 1], matrix[i - 1][j]) + 1;
        }
    }
    return matrix[b.length][a.length];
}

function checkAnswer() {
    const inputField = document.getElementById('user-input');
    const input = inputField.value.trim().toLowerCase();
    const item = practiceQueue[currentWordIndex];
    let correctAnswer = (currentStudyMode === 'german-to-arabic') ? item.arabic.toLowerCase() : item.german.toLowerCase();
    const feedback = document.getElementById('feedback');

    if (input === "show") {
        triggerShowAnswer();
        return;
    }

    if (input === correctAnswer) {
        if (isShowingCorrectWord) {
            feedback.innerText = "صح، بس كنت شايف الكلمة! 😉";
            feedback.className = "mt-4 font-bold min-h-[1.5rem] text-text-main";
            stats.incorrect++;
            if (showTimeout) clearTimeout(showTimeout);
            setTimeout(() => {
                currentWordIndex++;
                nextWord();
            }, 1500);
        } else {
            feedback.innerText = "صح يا وحش! ✓";
            feedback.className = "mt-4 font-bold min-h-[1.5rem] text-success";
            if (inputField.dataset.firstTry === "true") {
                stats.firstTry++;
            }
            stats.correctWords.push(item.german);
            setTimeout(() => {
                currentWordIndex++;
                nextWord();
            }, 1000);
        }
    } else {
        const distance = getEditDistance(input, correctAnswer);
        if (distance <= 2 && input.length > 2) {
            triggerFuzzyMatch(item);
        } else {
            feedback.innerText = "غلط، حاول تاني! ❌";
            inputField.value = '';
            feedback.className = "mt-4 font-bold min-h-[1.5rem] text-error";
            inputField.dataset.firstTry = "false";
            stats.incorrect++;
        }
    }
}

function triggerFuzzyMatch(item) {
    const wordDisplay = document.getElementById('word-display');
    const feedback = document.getElementById('feedback');
    const inputField = document.getElementById('user-input');

    feedback.innerText = "قريبة جداً! بص على الكلمة كويس..";
    feedback.className = "mt-4 font-bold min-h-[1.5rem] text-text-muted";
    
    const correctText = (currentStudyMode === 'german-to-arabic') ? item.arabic : item.german;
    wordDisplay.innerText = correctText;
    isShowingCorrectWord = true;
    inputField.value = '';
    inputField.dataset.firstTry = "false";

    showTimeout = setTimeout(() => {
        isShowingCorrectWord = false;
        wordDisplay.innerText = (currentStudyMode === 'german-to-arabic') ? item.german : item.arabic;
        feedback.innerText = "الكلمة اختفت! اكتبها دلوقتي عشان تتحسب First Try 🧠";
        inputField.dataset.firstTry = "true";
        inputField.focus();
    }, 10000);
}

function triggerShowAnswer() {
    const item = practiceQueue[currentWordIndex];
    const wordDisplay = document.getElementById('word-display');
    const inputField = document.getElementById('user-input');
    const feedback = document.getElementById('feedback');
    
    inputField.value = '';
    inputField.dataset.firstTry = "false";
    stats.usedShow++;

    feedback.innerText = "دي الإجابة.. ركز المرة الجاية! (هتختفي بعد 5 ثواني)";
    feedback.className = "mt-4 font-bold min-h-[1.5rem] text-text-main";

    const correctText = (currentStudyMode === 'german-to-arabic') ? item.arabic : item.german;
    wordDisplay.innerText = correctText;
    isShowingCorrectWord = true;
    
    if (showTimeout) clearTimeout(showTimeout);
    showTimeout = setTimeout(() => {
        isShowingCorrectWord = false;
        wordDisplay.innerText = (currentStudyMode === 'german-to-arabic') ? item.german : item.arabic;
        feedback.innerText = "";
        inputField.dataset.firstTry = "true";
        inputField.focus();
    }, 5000); 
}

function endSession() {
    showResults();
}

function showResults() {
    showScreen('result-screen');
    document.getElementById('stat-first-try').innerText = stats.firstTry;
    document.getElementById('stat-incorrect').innerText = stats.incorrect;
    document.getElementById('stat-show').innerText = stats.usedShow;

    const total = practiceQueue.length;
    const sessionPercent = (stats.firstTry / total) * 100;
    const msgElement = document.getElementById('mastery-message');
    const impElement = document.getElementById('improvement-message');

    if (globalAppMode === 'learning') {
        const improvement = saveLessonProgress(currentLesson.id, stats.firstTry, total, stats.correctWords);
        
        msgElement.innerText = `نتيجتك في هذه الجلسة: ${sessionPercent.toFixed(1)}% صح من أول مرة.`;
        msgElement.className = "text-[1.2rem] mt-8 mb-10 p-4 rounded-xl bg-primary/10 text-primary border border-primary";

        if (isLessonMastered(currentLesson.id)) {
            msgElement.innerText += `\n🔓 مبروك! لقد أتقنت 70% من كلمات الدرس، الآن يمكنك الدخول في مود التسميع!`;
            msgElement.className = "text-[1.2rem] mt-8 mb-10 p-4 rounded-xl bg-success/10 text-success border border-success";
        } else {
            const data = getSavedStats();
            const masteredCount = data.lessons[currentLesson.id]?.masteredWords.length || 0;
            let totalWordsInLesson = 0;
            for (const cat in currentLesson.categories) totalWordsInLesson += currentLesson.categories[cat].length;
            const needed = Math.ceil(totalWordsInLesson * 0.7) - masteredCount;
            
            if (needed > 0) {
                msgElement.innerText += `\n💪 مجهود جيد، يتبقى لك إتقان ${needed} كلمة إضافية لفتح مود التسميع.`;
            }
        }

        if (improvement > 0) {
            impElement.innerText = `تحسنت بنسبة ${improvement.toFixed(1)}% عن الجلسة السابقة! 📈`;
            impElement.className = "mt-2.5 text-base text-success";
        } else if (improvement < 0) {
            impElement.innerText = `أداء أقل بنسبة ${Math.abs(improvement).toFixed(1)}% عن المرة الماضية، شد حيلك! 📉`;
            impElement.className = "mt-2.5 text-base text-error";
        } else {
            impElement.innerText = "أداؤك مستقر في هذه الجلسة. ⚖️";
            impElement.className = "mt-2.5 text-base text-text-muted";
        }
    } else {
        msgElement.innerText = `أداء ممتاز في التسميع! استمر في المراجعة. 🌟`;
        msgElement.className = "text-[1.2rem] mt-8 mb-10 p-4 rounded-xl bg-primary/10 text-primary border border-primary";
        impElement.innerText = "";
    }
}

window.onload = loadWords;

document.getElementById('user-input')?.addEventListener('keypress', function (e) {
    if (e.key === 'Enter') {
        e.preventDefault();
        checkAnswer();
    }
});

function toggleInfoModal() {
    const modal = document.getElementById('info-modal');
    if (modal) {
        modal.classList.toggle('hidden');
        modal.classList.toggle('flex');
        if (!modal.classList.contains('hidden')) {
            // Prevent background scrolling when modal is open
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
    }
}

// Close modal when clicking outside of the info-text container
window.onclick = function(event) {
    const modal = document.getElementById('info-modal');
    if (modal && event.target === modal) {
        toggleInfoModal();
    }
}

// --- Event Listeners ---
document.addEventListener('DOMContentLoaded', () => {
    // Info Modal
    document.getElementById('info-btn').addEventListener('click', toggleInfoModal);
    document.getElementById('close-info').addEventListener('click', toggleInfoModal);
    document.getElementById('info-understand-btn').addEventListener('click', toggleInfoModal);

    // Mode Selection
    document.getElementById('mode-learning-btn').addEventListener('click', () => selectMode('learning'));
    document.getElementById('mode-practice-btn').addEventListener('click', () => selectMode('practice'));

    // Navigation
    document.getElementById('back-to-mode-btn').addEventListener('click', showModeScreen);
    document.getElementById('cancel-setup-btn').addEventListener('click', showMainMenu);
    document.getElementById('return-to-menu-btn').addEventListener('click', showMainMenu);

    // Practice
    document.getElementById('start-practice-btn').addEventListener('click', startPractice);
    document.getElementById('end-session-btn').addEventListener('click', endSession);

    // Reset Progress
    document.getElementById('reset-progress-btn')?.addEventListener('click', () => {
        if (confirm("هل أنت متأكد أنك تريد مسح كل تقدمك؟ لا يمكن التراجع عن هذا الفعل! ⚠️")) {
            localStorage.removeItem(STORAGE_KEY);
            alert("تم مسح كل البيانات بنجاح. سيتم إعادة تحميل الصفحة الآن.");
            window.location.reload();
        }
    });
});
