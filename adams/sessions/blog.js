import { initializeApp } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, deleteDoc, addDoc, getDocs, collection, query, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyACLl5PH2AZGzrJlnCTCsiTDHQYDlESU1k",
  authDomain: "adams-8d3eb.firebaseapp.com",
  projectId: "adams-8d3eb",
  appId: "1:868382292550:web:7752b8e7b01c4997ff2847"
};

// YouTube videos
document.querySelectorAll("[data-youtube]").forEach(box => {
  const id = box.dataset.youtube.trim();
  if (!id) return box.remove();
  const f = document.createElement("iframe");
  f.src = "https://www.youtube.com/embed/" + encodeURIComponent(id);
  f.title = "YouTube video"; f.allowFullscreen = true;
  box.append(f);
});

const root = document.getElementById("social"), post = root.dataset.post;
const url = location.origin + location.pathname, u = encodeURIComponent(url), t = encodeURIComponent(document.title);
root.innerHTML = `
  <p><button id="like" aria-pressed="false">♡ Like</button> <span id="count"></span></p>
  <h2>Share</h2>
  <p class="share">
    <a target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${u}">Facebook</a>
    <a target="_blank" rel="noopener" href="https://share.naver.com/web/shareView?url=${u}&title=${t}">Naver</a>
    <a target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?url=${u}&text=${t}">X</a>
    <a target="_blank" rel="noopener" href="https://www.linkedin.com/sharing/share-offsite/?url=${u}">LinkedIn</a>
    <button id="more">KakaoTalk, Instagram, more…</button>
    <button id="copy">Copy link</button>
  </p>
  <h2>Comments</h2>
  <ul id="comments"></ul>
  <textarea id="text" rows="3" maxlength="1000" aria-label="Your comment"></textarea>
  <button id="send">Post comment</button>
  <p id="msg" role="status"></p>`;
const $ = id => document.getElementById(id);
const say = x => $("msg").textContent = x;

async function copy() {
  try { await navigator.clipboard.writeText(url); say("Link copied. Paste it into KakaoTalk or Instagram."); }
  catch { say("Copy this address: " + url); }
}
$("copy").onclick = copy;
$("more").onclick = () => navigator.share ? navigator.share({ title: document.title, url }).catch(() => {}) : copy();

const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const likes = collection(db, "posts", post, "likes"), comments = collection(db, "posts", post, "comments");

async function refresh() {
  const me = auth.currentUser?.uid;
  const ids = (await getDocs(likes)).docs.map(d => d.id), liked = ids.includes(me);
  $("like").textContent = liked ? "♥ Liked" : "♡ Like";
  $("like").setAttribute("aria-pressed", liked);
  $("count").textContent = ids.length;
  $("comments").replaceChildren();
  (await getDocs(query(comments, orderBy("at")))).forEach(d => {
    const c = d.data(), li = document.createElement("li"), who = document.createElement("strong"), body = document.createElement("span");
    who.textContent = c.name; body.textContent = c.text; li.append(who, body);
    if (c.uid === me) {
      const del = document.createElement("button");
      del.textContent = "Delete";
      del.onclick = () => deleteDoc(d.ref).then(refresh).catch(e => say("Could not delete: " + e.code));
      li.append(del);
    }
    $("comments").append(li);
  });
}

// Signs in if needed; returns the member profile, or null
async function member() {
  if (!auth.currentUser) await signInWithPopup(auth, new GoogleAuthProvider());
  const snap = await getDoc(doc(db, "members", auth.currentUser.uid));
  if (snap.exists()) return snap.data();
  $("msg").innerHTML = 'Please <a href="../../members.html">join as a member</a> first.';
  return null;
}

async function run(button, action) {
  button.disabled = true; say("");
  try { const m = await member(); if (m) { await action(m); await refresh(); } }
  catch (e) { say("Something went wrong: " + e.code); }
  button.disabled = false;
}

$("like").onclick = () => run($("like"), async () => {
  const ref = doc(likes, auth.currentUser.uid);
  if ((await getDoc(ref)).exists()) await deleteDoc(ref); else await setDoc(ref, { at: serverTimestamp() });
});
$("send").onclick = () => run($("send"), async m => {
  const text = $("text").value.trim();
  if (!text) return say("Write a comment first.");
  await addDoc(comments, { uid: auth.currentUser.uid, name: m.name, text, at: serverTimestamp() });
  $("text").value = "";
});

onAuthStateChanged(auth, () => refresh().catch(e => say("Could not load comments: " + e.code)));
