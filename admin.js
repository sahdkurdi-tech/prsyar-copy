const listContainer = document.getElementById('questions-list');
const archivesContainer = document.getElementById('archives-list');
let questions = [];

// پشکنینی ئەدمین
auth.onAuthStateChanged(async (user) => {
    if (user) {
        const doc = await db.collection('users').doc(user.uid).get();
        if (doc.exists && doc.data().isAdmin === true) {
            init();
        } else {
            window.location.href = "index.html";
        }
    } else {
        window.location.href = "index.html";
    }
});

function init() {
    fetchQuestions();
    fetchArchives();
    // fetchStats(); لابرا چونکە ئێستا لەگەڵ یاریزانەکان هەژمار دەکرێت
    fetchOnlinePlayers();
    fetchAdmins();
}

// ==========================================
// ١. بەڕێوەبردنی پرسیارەکان
// ==========================================

function fetchQuestions() {
    db.collection('questions').orderBy('order', 'asc').onSnapshot(snap => {
        questions = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        document.getElementById('q-count').innerText = questions.length;
        renderList();
    });
}

function fetchStats() {
    db.collection('users').onSnapshot(snap => {
        document.getElementById('p-count').innerText = snap.size || 0;
    });
}

function renderList() {
    listContainer.innerHTML = '';
    if (questions.length === 0) {
        listContainer.innerHTML = `
            <div class="flex flex-col items-center justify-center py-12 text-slate-500 border-2 border-dashed border-white/5 rounded-2xl bg-white/5">
                <i class="fa-solid fa-clipboard-list text-5xl mb-4 text-slate-600"></i>
                <p class="font-bold">لیستەکە بەتاڵە</p>
            </div>`;
        return;
    }

    questions.forEach((q, index) => {
        const div = document.createElement('div');
        div.className = 'q-item flex items-center gap-4 p-4 rounded-xl border border-white/5 bg-white/5 hover:bg-white/10 transition-all group relative overflow-hidden cursor-move mb-3 shadow-lg';
        div.draggable = true;
        div.dataset.id = q.id;

        const correctText = q.options && q.options[q.correctIndex] ? q.options[q.correctIndex] : 'نادیار';
        const timeBadge = q.duration > 0
            ? `<span class="flex items-center gap-1 bg-amber-500/10 px-2 py-1 rounded text-[10px] text-amber-500 border border-amber-500/20 font-bold"><i class="fa-regular fa-clock"></i> ${q.duration} چرکە</span>`
            : `<span class="flex items-center gap-1 bg-white/5 px-2 py-1 rounded text-[10px] text-slate-400 border border-white/10 font-bold"><i class="fa-solid fa-infinity"></i> بێ کات</span>`;

        div.innerHTML = `
            <div class="cursor-grab text-slate-600 hover:text-amber-500 p-2 transition"><i class="fa-solid fa-grip-vertical"></i></div>
            <div class="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center font-black text-amber-500 shadow-inner shrink-0 border border-white/10 text-lg">${index + 1}</div>
            <div class="flex-1 min-w-0 z-10">
                <h4 class="text-white font-bold text-lg truncate mb-1 drop-shadow-sm">${q.text}</h4>
                <div class="flex flex-wrap gap-2 text-xs">
                    ${timeBadge}
                    <span class="flex items-center gap-1 bg-emerald-500/10 px-2 py-1 rounded text-[10px] text-emerald-400 border border-emerald-500/20 font-bold"><i class="fa-solid fa-check"></i> ${correctText}</span>
                </div>
            </div>
            <div class="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                <button onclick="editQuestion('${q.id}')" class="w-9 h-9 rounded-lg bg-indigo-500/20 hover:bg-indigo-500 text-indigo-400 hover:text-white transition flex items-center justify-center border border-indigo-500/30"><i class="fa-solid fa-pen"></i></button>
                <button onclick="deleteQuestion('${q.id}')" class="w-9 h-9 rounded-lg bg-red-500/20 hover:bg-red-500 text-red-400 hover:text-white transition flex items-center justify-center border border-red-500/30"><i class="fa-solid fa-trash"></i></button>
            </div>
        `;
        addDragEvents(div);
        listContainer.appendChild(div);
    });
}

// ==========================================
// ٢. فۆرم و سەیڤکردن
// ==========================================

async function saveQuestion() {
    const text = document.getElementById('q-text').value;
    const inputs = document.querySelectorAll('.opt');
    const options = Array.from(inputs).map(i => i.value);
    const correctIdx = parseInt(document.getElementById('correct-idx').value);
    const timeInput = document.getElementById('q-time').value;
    const editId = document.getElementById('edit-id').value;

    if (!text) return alert('تکایە دەقی پرسیار بنووسە');

    const time = timeInput ? parseInt(timeInput) : 0;
    const btn = document.getElementById('btn-save');
    const originalContent = btn.innerHTML;

    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    btn.disabled = true;

    try {
        if (editId) {
            await db.collection('questions').doc(editId).update({ text, options, correctIndex: correctIdx, duration: time });
            cancelEdit();
        } else {
            const order = questions.length;
            await db.collection('questions').add({ text, options, correctIndex: correctIdx, duration: time, order, createdAt: firebase.firestore.FieldValue.serverTimestamp() });
        }
        resetForm();
    } catch (e) { alert(e.message); } finally { btn.innerHTML = originalContent; btn.disabled = false; }
}

function resetForm() {
    document.getElementById('q-text').value = '';
    document.querySelectorAll('.opt').forEach(i => i.value = '');
    document.getElementById('q-time').value = '';
}

function editQuestion(id) {
    const q = questions.find(item => item.id === id);
    document.getElementById('q-text').value = q.text;
    const inputs = document.querySelectorAll('.opt');
    q.options.forEach((opt, i) => inputs[i].value = opt);
    document.getElementById('correct-idx').value = q.correctIndex;
    document.getElementById('q-time').value = q.duration;
    document.getElementById('edit-id').value = id;

    const btnSave = document.getElementById('btn-save');
    btnSave.innerHTML = '<i class="fa-solid fa-check ml-2"></i> نوێکردنەوە';
    btnSave.className = "w-auto px-10 bg-indigo-600 hover:bg-indigo-500 text-white font-black mt-0 shadow-[0_0_20px_rgba(99,102,241,0.4)]";
    document.getElementById('form-title').innerHTML = '<i class="fa-solid fa-pen text-indigo-400 text-2xl"></i> دەستکاریکردن';
    document.getElementById('btn-cancel').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function cancelEdit() {
    document.getElementById('edit-id').value = '';
    resetForm();
    const btnSave = document.getElementById('btn-save');
    btnSave.innerHTML = '<i class="fa-solid fa-save ml-2"></i> سەیڤکردن';
    btnSave.className = "w-auto px-10 bg-amber-500 hover:bg-amber-400 text-slate-900 font-black mt-0 shadow-[0_0_20px_rgba(251,191,36,0.4)]";
    document.getElementById('form-title').innerHTML = '<i class="fa-solid fa-circle-plus text-amber-500 text-2xl"></i> زیادکردنی پرسیار';
    document.getElementById('btn-cancel').classList.add('hidden');
}

async function deleteQuestion(id) {
    if (confirm('دڵنیای لە سڕینەوە؟')) await db.collection('questions').doc(id).delete();
}

function addDragEvents(item) {
    item.addEventListener('dragstart', () => item.classList.add('opacity-50'));
    item.addEventListener('dragend', () => {
        item.classList.remove('opacity-50');
        updateOrderInFirebase();
    });
}

listContainer.addEventListener('dragover', (e) => {
    e.preventDefault();
    const draggingItem = document.querySelector('.opacity-50');
    const siblings = [...listContainer.querySelectorAll('.q-item:not(.opacity-50)')];
    const nextSibling = siblings.find(sibling => e.clientY <= sibling.getBoundingClientRect().top + sibling.getBoundingClientRect().height / 2);
    listContainer.insertBefore(draggingItem, nextSibling);
});

async function updateOrderInFirebase() {
    const items = document.querySelectorAll('.q-item');
    const batch = db.batch();
    items.forEach((item, newIndex) => {
        const id = item.dataset.id;
        const ref = db.collection('questions').doc(id);
        batch.update(ref, { order: newIndex });
    });
    await batch.commit();
}

// ==========================================
// ٤. کۆنتڕۆڵ و ئەرشیفی زیرەک
// ==========================================

async function startGameNow() {
    if (!confirm("یاری دەستپێبکات؟")) return;
    const startTime = Date.now() + 3000;
    await db.collection('config').doc('state').set({ status: 'active', startTime: startTime });
}

async function scheduleGame() {
    const timeInput = document.getElementById('schedule-time').value;
    if (!timeInput) return alert("کات دیاری بکە");
    const startTime = new Date(timeInput).getTime();
    if (startTime < Date.now()) return alert("کاتەکە هەڵەیە");
    await db.collection('config').doc('state').set({ status: 'active', startTime: startTime });
    alert("کات دیاریکرا");
}

async function archiveAndReset() {
    if (!confirm("ئایا دڵنیای دەتەوێت ئەنجامەکان ئەرشیف بکەیت و یارییەکە ڕیسێت بکەیتەوە؟ (پرسیارەکان وەک خۆیان دەمێننەوە)")) return;

    const btn = document.querySelector('button[onclick="archiveAndReset()"]');
    const originalContent = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> چاوەڕێبە...';
    btn.disabled = true;

    try {
        const qSnap = await db.collection('questions').orderBy('order').get();
        const archivedQuestions = qSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const aSnap = await db.collection('answers').get();
        const archivedAnswers = aSnap.docs.map(d => d.data());

        const playerData = {};
        archivedAnswers.forEach(ans => {
            if (!playerData[ans.uid]) {
                playerData[ans.uid] = {
                    name: ans.name,
                    uid: ans.uid,
                    totalScore: 0,
                    answers: {}
                };
            }
            playerData[ans.uid].totalScore += ans.score;
            playerData[ans.uid].answers[ans.qId] = {
                score: ans.score,
                selectedIdx: ans.selectedIdx !== undefined ? ans.selectedIdx : -1
            };
        });

        if (Object.keys(playerData).length > 0 || archivedQuestions.length > 0) {
            await db.collection('history').add({
                date: firebase.firestore.FieldValue.serverTimestamp(),
                questions: archivedQuestions,
                players: playerData,
                summary: Object.values(playerData).reduce((acc, p) => ({ ...acc, [p.name]: p.totalScore }), {})
            });
        }

        const batch = db.batch();
        aSnap.docs.forEach(doc => batch.delete(doc.ref));
        await batch.commit();

        await db.collection('config').doc('state').set({ status: 'waiting', startTime: null });

        alert("ئەرشیف کرا! ئەنجامەکان پاککرانەوە بەڵام پرسیارەکان وەک خۆیان مانەوە بۆ یاری داهاتوو.");

    } catch (error) {
        console.error("Error resetting:", error);
        alert("هەڵەیەک ڕوویدا: " + error.message);
    } finally {
        btn.innerHTML = originalContent;
        btn.disabled = false;
    }
}

async function fetchArchives() {
    const list = document.getElementById('archives-list');

    db.collection('history').orderBy('date', 'desc').limit(10).onSnapshot(snap => {
        list.innerHTML = '';
        if (snap.empty) {
            list.innerHTML = '<p class="text-xs text-slate-500 text-center py-4 italic">هیچ داتایەک نییە</p>';
            return;
        }

        snap.docs.forEach(doc => {
            const data = doc.data();
            const date = data.date ? data.date.toDate().toLocaleString('ku') : 'N/A';
            const playerCount = data.players ? Object.keys(data.players).length : 0;

            let winner = "کەس نییە";
            let maxScore = -1;
            if (data.summary) {
                for (const [name, score] of Object.entries(data.summary)) {
                    if (score > maxScore) { maxScore = score; winner = name; }
                }
            }

            const item = document.createElement('div');
            item.className = 'flex justify-between items-center p-3 mb-2 rounded-xl border border-white/5 bg-white/5 hover:bg-white/10 transition group';
            item.innerHTML = `
                <div>
                    <span class="text-amber-500 text-xs font-bold block mb-1"><i class="fa-solid fa-trophy mr-1"></i> ${winner}</span>
                    <span class="text-slate-500 text-[10px] block font-mono">${date} <span class="mx-1">|</span> <i class="fa-solid fa-users"></i> ${playerCount}</span>
                </div>
                <div class="flex gap-2 opacity-70 group-hover:opacity-100 transition">
                    <button onclick="viewArchiveDetails('${doc.id}')" class="text-xs bg-indigo-500/20 hover:bg-indigo-500 text-indigo-400 hover:text-white px-3 py-1.5 rounded-lg transition border border-indigo-500/30">بینین</button>
                    <button onclick="deleteSingleArchive('${doc.id}')" class="text-xs bg-red-500/20 hover:bg-red-500 text-red-400 hover:text-white px-3 py-1.5 rounded-lg transition border border-red-500/30"><i class="fa-solid fa-trash"></i></button>
                </div>
            `;
            list.appendChild(item);
        });
    });
}

async function deleteSingleArchive(id) {
    if (confirm("دڵنیای لە سڕینەوەی ئەم ئەرشیفە؟")) await db.collection('history').doc(id).delete();
}

let currentArchiveData = null;

async function viewArchiveDetails(docId) {
    const doc = await db.collection('history').doc(docId).get();
    if (!doc.exists) return;

    currentArchiveData = doc.data();
    const date = currentArchiveData.date ? currentArchiveData.date.toDate().toLocaleString('ku') : 'N/A';
    showPlayerList(date);

    const modal = document.getElementById('archive-modal');
    modal.classList.remove('hidden');
    modal.style.display = "flex";
}

function showPlayerList(dateLabel) {
    const players = currentArchiveData.players || {};
    const sortedPlayers = Object.values(players).sort((a, b) => b.totalScore - a.totalScore);
    const winner = sortedPlayers.length > 0 ? sortedPlayers[0].name : "کەس نییە";

    document.getElementById('modal-date').innerText = dateLabel;
    document.getElementById('modal-winner').innerText = winner;

    const contentDiv = document.getElementById('modal-content');
    contentDiv.innerHTML = '';

    if (sortedPlayers.length === 0) {
        contentDiv.innerHTML = '<p class="text-center text-slate-500">هیچ یاریزانێک نییە</p>';
        return;
    }

    sortedPlayers.forEach((p, index) => {
        const row = document.createElement('div');
        row.className = "flex justify-between items-center p-3 mb-2 rounded-xl bg-black/20 border border-white/5 cursor-pointer hover:bg-white/10 transition";
        row.onclick = () => showPlayerDetails(p.uid);

        let rankColor = "text-slate-500";
        if (index === 0) rankColor = "text-amber-400 font-black";
        if (index === 1) rankColor = "text-slate-300 font-bold";
        if (index === 2) rankColor = "text-orange-400 font-bold";

        row.innerHTML = `
            <div class="flex items-center gap-3">
                <span class="w-6 text-center ${rankColor} text-lg">${index + 1}</span>
                <div class="flex flex-col">
                     <span class="text-slate-200 font-bold">${p.name}</span>
                     <span class="text-[10px] text-slate-500">کلیک بکە بۆ وردەکاری</span>
                </div>
            </div>
            <span class="bg-emerald-500/10 px-3 py-1 rounded text-sm text-emerald-400 font-mono font-bold border border-emerald-500/20">${p.totalScore}</span>
        `;
        contentDiv.appendChild(row);
    });
}

function showPlayerDetails(uid) {
    if (!currentArchiveData) return;

    const player = currentArchiveData.players[uid];
    const questions = currentArchiveData.questions || [];
    const contentDiv = document.getElementById('modal-content');

    contentDiv.innerHTML = `
        <div class="mb-4">
            <button onclick="showPlayerList('${document.getElementById('modal-date').innerText}')" class="text-sm text-slate-400 hover:text-white flex items-center gap-2">
                <i class="fa-solid fa-arrow-right"></i> گەڕانەوە بۆ لیست
            </button>
        </div>
        <div class="text-center mb-6">
            <h2 class="text-2xl font-bold text-white">${player.name}</h2>
            <span class="text-emerald-400 font-mono text-lg">${player.totalScore} خاڵ</span>
        </div>
    `;

    if (questions.length === 0) {
        contentDiv.innerHTML += '<p class="text-center text-slate-500">پرسیارەکان خەزن نەکراون (هی ئەرشیفە کۆنەکانن)</p>';
        return;
    }

    questions.forEach((q, i) => {
        const pAns = player.answers[q.id];
        const hasAnswered = pAns !== undefined;
        const selectedIdx = hasAnswered ? pAns.selectedIdx : -1;
        const isCorrect = hasAnswered && pAns.score > 0;

        let borderColor = "border-white/5";
        let statusIcon = '<i class="fa-solid fa-minus text-slate-600"></i>';

        if (hasAnswered) {
            if (isCorrect) {
                borderColor = "border-emerald-500/50";
                statusIcon = '<i class="fa-solid fa-check text-emerald-500"></i>';
            } else {
                borderColor = "border-red-500/50";
                statusIcon = '<i class="fa-solid fa-xmark text-red-500"></i>';
            }
        }

        const qCard = document.createElement('div');
        qCard.className = `p-4 mb-3 rounded-xl bg-black/30 border ${borderColor} relative overflow-hidden`;

        let optionsHTML = '<div class="grid grid-cols-2 gap-2 mt-3 text-xs">';
        q.options.forEach((opt, idx) => {
            let optClass = "bg-white/5 text-slate-400";
            if (idx === q.correctIndex) optClass = "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30";
            if (idx === selectedIdx) {
                if (idx === q.correctIndex) {
                    optClass = "bg-emerald-500 text-black font-bold shadow-[0_0_10px_rgba(16,185,129,0.5)]";
                } else {
                    optClass = "bg-red-500/20 text-red-400 border border-red-500/30 line-through";
                }
            }
            optionsHTML += `<div class="p-2 rounded-lg ${optClass} text-center transition">${opt}</div>`;
        });
        optionsHTML += '</div>';

        qCard.innerHTML = `
            <div class="flex justify-between items-start gap-3">
                <span class="text-white font-bold text-sm leading-relaxed">${i + 1}. ${q.text}</span>
                <div class="text-lg">${statusIcon}</div>
            </div>
            ${optionsHTML}
        `;
        contentDiv.appendChild(qCard);
    });
}

function closeModal() {
    document.getElementById('archive-modal').classList.add('hidden');
    document.getElementById('archive-modal').style.display = "none";
}

// ==========================================
// ٥. بەڕێوەبردنی یاریزانەکان (نوێ)
// ==========================================

function fetchOnlinePlayers() {
    const list = document.getElementById('active-players-list');
    const countLabel = document.getElementById('p-count'); // ژمارە گەورەکە بۆ ئۆنلاین
    const smallCountLabel = document.getElementById('live-player-count'); // ژمارە بچووکەکە بۆ (Online / Total)

    // ریزکردن بەپێی کاتی بینین (lastSeen)
    db.collection('users').orderBy('lastSeen', 'desc').onSnapshot(snap => {
        list.innerHTML = '';
        let totalCount = 0;
        let onlineCount = 0;

        // کاتی ئێستا
        const now = Date.now();

        snap.docs.forEach(doc => {
            const user = doc.data();
            const uid = doc.id;

            if (user.isAdmin) return;
            totalCount++;

            // >>>>> پشکنینی ئۆنلاین بوون <<<<<
            let isOnline = false;
            let statusHTML = '';

            if (user.lastSeen) {
                // ئەگەر جیاوازی کاتەکە کەمتر بوو لە 25 چرکە، واتە ئۆنلاینە
                const lastSeenTime = user.lastSeen.toDate().getTime();
                const diff = (now - lastSeenTime) / 1000; // بە چرکە

                if (diff < 75) {
                    isOnline = true;
                    onlineCount++;
                    statusHTML = `<span class="flex h-3 w-3 relative">
                                    <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                    <span class="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                                  </span>`;
                } else {
                    // ئۆفلاین (خۆڵەمێشی)
                    statusHTML = `<span class="h-3 w-3 rounded-full bg-slate-600 border border-white/10"></span>`;
                }
            } else {
                // ئەگەر هەرگیز نەهاتبێت (خۆڵەمێشی)
                statusHTML = `<span class="h-3 w-3 rounded-full bg-slate-600 border border-white/10"></span>`;
            }

            // وێنە یان ئایکۆن
            let avatarHTML = '';
            if (user.photoURL) {
                avatarHTML = `<img src="${user.photoURL}" class="w-10 h-10 rounded-full object-cover border-2 border-white/10 shadow-sm ${isOnline ? 'grayscale-0' : 'grayscale opacity-50'}">`;
            } else {
                avatarHTML = `<div class="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center text-slate-400 border border-white/10 ${isOnline ? '' : 'opacity-50'}"><i class="fa-solid fa-user"></i></div>`;
            }

            const item = document.createElement('div');
            // ئەگەر ئۆنلاین بوو ڕەنگی باکگراوندەکەی تۆزێک کاڵتر بێت
            const activeClass = isOnline ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-white/5 border-white/5 opacity-70';

            item.className = `flex justify-between items-center p-3 rounded-xl border transition group ${activeClass}`;

            item.innerHTML = `
                <div class="flex items-center gap-3">
                    <div class="relative">
                        ${avatarHTML}
                        <div class="absolute -bottom-1 -right-1 border-2 border-slate-900 rounded-full">
                            ${statusHTML}
                        </div>
                    </div>
                    <div class="flex flex-col">
                        <span class="text-white font-bold text-sm max-w-[150px] truncate ${isOnline ? '' : 'text-slate-400'}">${user.name || 'بێ ناو'}</span>
                        <span class="text-[10px] ${isOnline ? 'text-emerald-400' : 'text-slate-600'} font-mono font-bold">
                            ${isOnline ? 'ONLINE' : 'OFFLINE'}
                        </span>
                    </div>
                </div>
                
                <button onclick="kickUser('${uid}', '${user.name}')" class="w-8 h-8 rounded-lg bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white transition flex items-center justify-center border border-red-500/20" title="دەرکردن">
                    <i class="fa-solid fa-user-xmark"></i>
                </button>
            `;
            list.appendChild(item);
        });

        // لێرە ژمارەی تەنها ئۆنلاینەکان نیشان دەدەین لە جیاتی هەموویان
        if (smallCountLabel) smallCountLabel.innerText = `${onlineCount} / ${totalCount}`;
        if (countLabel) countLabel.innerText = onlineCount;

        // ئەگەر هیچ یاریزانێک نەبوو
        if (totalCount === 0) {
            list.innerHTML = `
                <div class="text-center py-8 text-slate-500 opacity-50">
                    <i class="fa-solid fa-users-slash text-3xl mb-2"></i>
                    <p class="text-xs">هیچ یاریزانێک نییە</p>
                </div>`;
        }
    });
}

// فانکشنی دەرکردن (سڕینەوەی دۆکیۆمێنت)
async function kickUser(uid, name) {
    if (confirm(`دڵنیای دەوێت یاریزان (${name}) دەربکەیت؟ \nئەم کردارە ناگەڕێتەوە!`)) {
        try {
            await db.collection('users').doc(uid).delete();
            console.log("User deleted:", uid);
        } catch (error) {
            alert("هەڵە ڕوویدا: " + error.message);
        }
    }
}

// ==========================================
// ٦. بەڕێوەبردنی هەموو ئەکاونتەکان (User Manager)
// ==========================================

let allUsersCache = []; // بۆ هەڵگرتنی داتاکان تا گەڕان خێرا بێت

async function openUsersManager() {
    const modal = document.getElementById('users-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');

    // هێنانی داتاکان
    await fetchAllRegisteredUsers();
}

// ==========================================
// سڕینەوەی هەموو پرسیارەکان بە یەکجار
// ==========================================
async function deleteAllQuestions() {
    // ١. وەرگرتنی ڕەزامەندی (بۆ ئەوەی بە هەڵە نەسڕدرێتەوە)
    const isConfirmed = confirm("⚠️ ئاگاداری!\n\nئایا دڵنیای دەتەوێت هەموو پرسیارەکان بسڕیتەوە؟\n\nئەم کردارە ناگەڕێتەوە!");

    if (!isConfirmed) return;

    // گۆڕینی دەقی دوگمەکە بۆ ئەوەی دیار بێت کار دەکات (Optional)
    const btnText = event.target.innerText; // پاراستنی دەقە کۆنەکە

    try {
        // ٢. هێنانی هەموو پرسیارەکان
        const snapshot = await db.collection('questions').get();

        if (snapshot.empty) {
            alert("هیچ پرسیارێک نییە بۆ سڕینەوە!");
            return;
        }

        // ٣. بەکارهێنانی Batch (بۆ ئەوەی هەمووی بەیەکەوە بسڕێتەوە نەک یەک یەک)
        const batch = db.batch();

        snapshot.docs.forEach(doc => {
            batch.delete(doc.ref);
        });

        // جێبەجێکردنی سڕینەوەکە
        await batch.commit();

        alert("سەرکەوتوو بوو! هەموو پرسیارەکان سڕانەوە.");

        // نوێکردنەوەی لیستەکە (لێرەدا پێویست ناکات چونکە listenerـمان هەیە خۆی نوێ دەبێتەوە)

    } catch (error) {
        console.error("Error deleting questions:", error);
        alert("هەڵەیەک ڕوویدا: " + error.message);
    }
}

function closeUsersModal() {
    const modal = document.getElementById('users-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

async function fetchAllRegisteredUsers() {
    const container = document.getElementById('all-users-list-container');
    container.innerHTML = '<div class="text-center py-10"><i class="fa-solid fa-spinner fa-spin text-3xl text-indigo-500"></i><p class="text-slate-500 mt-2">جارێكی تر داتاکان دەهێنرێن...</p></div>';

    try {
        const snap = await db.collection('users').orderBy('createdAt', 'desc').get(); // بەپێی کاتی دروستکردن

        allUsersCache = [];
        snap.forEach(doc => {
            allUsersCache.push({
                id: doc.id,
                ...doc.data()
            });
        });

        renderUsersList(allUsersCache);

    } catch (error) {
        console.error(error);
        container.innerHTML = `<div class="text-center text-red-400 py-10">هەڵە: ${error.message}</div>`;
    }
}

function renderUsersList(users) {
    const container = document.getElementById('all-users-list-container');
    const countBadge = document.getElementById('total-users-badge');

    container.innerHTML = '';
    countBadge.innerText = users.length;

    if (users.length === 0) {
        container.innerHTML = `
            <div class="text-center py-12 text-slate-500 opacity-50">
                <i class="fa-solid fa-users-slash text-4xl mb-3"></i>
                <p>هیچ ئەکاونتێک نەدۆزرایەوە</p>
            </div>`;
        return;
    }

    users.forEach(user => {
        // ئەگەر ئەدمین بوو، با دەرنەکەوێت بۆ ئەوەی بە هەڵە نەی سڕیتەوە
        if (user.isAdmin) return;

        // دیاریکردنی وێنە
        let avatarHTML = '';
        if (user.photoURL) {
            avatarHTML = `<img src="${user.photoURL}" class="w-12 h-12 rounded-full object-cover border-2 border-indigo-500/20">`;
        } else {
            avatarHTML = `<div class="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center text-slate-500 border border-white/10 text-lg"><i class="fa-solid fa-user"></i></div>`;
        }

        // فۆرماتکردنی کات
        let joinedDate = 'نادیار';
        if (user.createdAt) {
            joinedDate = user.createdAt.toDate().toLocaleDateString('ku');
        }

        const item = document.createElement('div');
        item.className = 'flex justify-between items-center p-4 rounded-2xl bg-white/5 border border-white/5 hover:bg-white/10 transition group';

        item.innerHTML = `
            <div class="flex items-center gap-4">
                ${avatarHTML}
                <div class="flex flex-col">
                    <span class="text-white font-bold text-lg">${user.name || 'بێ ناو'}</span>
                    <span class="text-xs text-indigo-400 font-mono mb-1">${user.email || 'No Email'}</span>
                    <span class="text-[10px] text-slate-500">بەرواری دروستکردن: ${joinedDate} • ID: ${user.id}</span>
                </div>
            </div>
            
            <button onclick="deleteFullAccount('${user.id}', '${user.name}')" class="px-4 py-2 rounded-xl bg-red-500/10 hover:bg-red-600 text-red-500 hover:text-white border border-red-500/20 transition flex items-center gap-2 group-hover:shadow-lg">
                <i class="fa-solid fa-trash-can"></i> <span>سڕینەوە</span>
            </button>
        `;
        container.appendChild(item);
    });
}

// فلتەرکردن (گەڕان)
function filterUsersList() {
    const query = document.getElementById('user-search-input').value.toLowerCase();
    const filtered = allUsersCache.filter(user => {
        const name = (user.name || '').toLowerCase();
        const email = (user.email || '').toLowerCase();
        return name.includes(query) || email.includes(query);
    });
    renderUsersList(filtered);
}

// سڕینەوەی یەکجاری
async function deleteFullAccount(uid, name) {
    if (!confirm(`⚠️ ئاگاداری!\n\nئایا دڵنیای دەتەوێت ئەکاونتی (${name}) بەتەواوی بسڕیتەوە؟\n\nئەم کردارە ناگەڕێتەوە و هەموو داتاکانی دەفەوتێن.`)) {
        return;
    }

    try {
        // سڕینەوەی دۆکیۆمێنتەکە لە users
        await db.collection('users').doc(uid).delete();

        // هەوڵدان بۆ سڕینەوەی وەڵامەکانیشی (ئەگەر هەبێت) - ئیختیاری
        const answersSnap = await db.collection('answers').where('uid', '==', uid).get();
        const batch = db.batch();
        answersSnap.forEach(doc => batch.delete(doc.ref));
        await batch.commit();

        // نوێکردنەوەی لیستەکە بەبێ ڕیفرێش
        allUsersCache = allUsersCache.filter(u => u.id !== uid);
        filterUsersList(); // دووبارە ڕەندەرکردنەوە

        alert(`ئەکاونتی ${name} بە سەرکەوتوویی سڕایەوە.`);

    } catch (error) {
        console.error(error);
        alert("هەڵە ڕوویدا: " + error.message);
    }
}

// ==========================================
// هێنانی لیستی ئەدمینەکان
// ==========================================
// ==========================================
// هێنانی لیستی ئەدمینەکان
// ==========================================
function fetchAdmins() {
    const list = document.getElementById('admins-list');

    // تەنها ئەوانە دەهێنێت کە isAdmin یان trueـە
    db.collection('users').where('isAdmin', '==', true).onSnapshot(snap => {
        list.innerHTML = '';

        if (snap.empty) {
            list.innerHTML = '<p class="text-xs text-slate-500 text-center">هیچ ئەدمینێک نییە</p>';
            return;
        }

        const now = Date.now();

        snap.docs.forEach(doc => {
            const user = doc.data();

            // پشکنینی ئۆنلاین بوون
            let isOnline = false;
            let statusHTML = '';

            if (user.lastSeen) {
                const lastSeenTime = user.lastSeen.toDate().getTime();
                const diff = (now - lastSeenTime) / 1000;

                if (diff < 75) {
                    isOnline = true;
                    statusHTML = `<span class="flex h-2.5 w-2.5 relative">
                                    <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                                    <span class="relative inline-flex rounded-full h-2.5 w-2.5 bg-indigo-500"></span>
                                  </span>`;
                } else {
                    statusHTML = `<span class="h-2.5 w-2.5 rounded-full bg-slate-600 border border-white/10"></span>`;
                }
            } else {
                statusHTML = `<span class="h-2.5 w-2.5 rounded-full bg-slate-600 border border-white/10"></span>`;
            }

            // وێنە
            let avatarHTML = '';
            if (user.photoURL) {
                avatarHTML = `<img src="${user.photoURL}" class="w-8 h-8 rounded-full object-cover border border-white/10">`;
            } else {
                avatarHTML = `<div class="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 border border-white/10 text-xs"><i class="fa-solid fa-user-shield"></i></div>`;
            }

            // لێرە چارەسەری کێشەی undefined کراوە
            const userEmail = user.email ? user.email : "ئیمەیڵ شاراوەیە";
            const userName = user.name ? user.name : "ئەدمین";

            const item = document.createElement('div');
            item.className = `flex justify-between items-center p-2.5 rounded-lg border transition ${isOnline ? 'bg-indigo-500/10 border-indigo-500/30' : 'bg-white/5 border-white/5 opacity-70'}`;

            item.innerHTML = `
                <div class="flex items-center gap-3">
                    <div class="relative">
                        ${avatarHTML}
                        <div class="absolute -bottom-1 -right-1">
                            ${statusHTML}
                        </div>
                    </div>
                    <div class="flex flex-col">
                        <span class="text-white font-bold text-sm leading-tight">${userName}</span>
                        <span class="text-[10px] text-indigo-300 font-mono">${userEmail}</span>
                    </div>
                </div>
                ${isOnline ? '<span class="text-[9px] bg-indigo-500 text-white px-2 py-0.5 rounded-full font-bold">ONLINE</span>' : ''}
            `;
            list.appendChild(item);
        });
    });
}

// ==========================================
// چوونە دەرەوەی ئەدمین
// ==========================================
function logoutAdmin() {
    if (confirm("دڵنیای دەتەوێت لە پەنێڵی ئەدمین بچیتە دەرەوە؟")) {
        auth.signOut().then(() => {
            window.location.href = "index.html"; // گەڕانەوە بۆ لاپەڕەی سەرەکی
        }).catch((error) => {
            alert("هەڵەیەک ڕوویدا لە کاتی چوونە دەرەوە: " + error.message);
        });
    }
}