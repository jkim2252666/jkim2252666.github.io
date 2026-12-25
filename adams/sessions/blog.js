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

/* ===== Write and publish posts (author only) ===== */
import { onSnapshot } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";

const AUTHOR = "jkim2252666@gmail.com";
const article = document.querySelector("article"), postRef = doc(db, "posts", post);
const add = (tag, props) => Object.assign(document.createElement(tag), props);

const bar = add("p", {}), view = add("div", {}), panel = add("div", { hidden: true });
const writeBtn = add("button", { textContent: "✎ Write here", hidden: true });
const signBtn = add("button", { textContent: "Author sign in" });
bar.append(writeBtn);
article.before(bar, view, panel);
root.after(signBtn);
signBtn.onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).catch(e => alert("Sign-in failed: " + e.code));

const load = (tag, props) => new Promise((ok, fail) => document.head.append(add(tag, { ...props, onload: ok, onerror: fail })));
const cdn = "https://cdn.jsdelivr.net/npm/quill@2.0.3/dist/";
const ready = Promise.all([
  load("link", { rel: "stylesheet", href: cdn + "quill.snow.css" }),
  load("script", { src: cdn + "quill.js" })
]);

let saved = null, reader, editor;

// Show the published post to everyone
onSnapshot(postRef, async snap => {
  if (!snap.exists() || !snap.data().delta) return;
  saved = JSON.parse(snap.data().delta);
  await ready;
  if (!reader) {
    const box = add("div", { className: "post" });
    view.append(box);
    reader = new Quill(box, { theme: "snow", readOnly: true, modules: { toolbar: false } });
  }
  reader.setContents(saved);
  article.hidden = true;
  view.hidden = !panel.hidden;
});

// Shrink a photo so it fits in the database
async function shrink(file) {
  const img = await createImageBitmap(file), k = Math.min(1, 1000 / img.width);
  const c = add("canvas", { width: img.width * k, height: img.height * k }), g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.75);
}

function insert(type, value) {
  const at = editor.getSelection(true).index;
  editor.insertEmbed(at, type, value, "user");
  editor.setSelection(at + 1);
}

function pickImage() {
  const input = add("input", { type: "file", accept: "image/*" });
  input.onchange = async () => {
    try { insert("image", await shrink(input.files[0])); }
    catch { alert("This picture could not be read. Try a JPG or PNG file."); }
  };
  input.click();
}

function pickVideo() {
  const link = prompt("Paste the YouTube address");
  if (!link) return;
  const id = link.match(/(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([\w-]{11})/)?.[1];
  if (!id) return alert("That does not look like a YouTube address.");
  insert("video", "https://www.youtube.com/embed/" + id);
}

writeBtn.onclick = async () => {
  await ready;
  if (!editor) {
    const box = add("div", {}), note = add("span", { role: "status" });
    const publish = add("button", { textContent: "Publish" }), cancel = add("button", { textContent: "Cancel" });
    panel.append(box, publish, cancel, note);
    editor = new Quill(box, {
      theme: "snow",
      placeholder: "Write here…",
      modules: { toolbar: {
        container: [[{ header: [2, 3, false] }], ["bold", "italic", "underline"], [{ list: "ordered" }, { list: "bullet" }], ["blockquote", "code-block"], ["link", "image", "video"], ["clean"]],
        handlers: { image: pickImage, video: pickVideo }
      } }
    });
    const close = () => { panel.hidden = true; bar.hidden = false; view.hidden = false; article.hidden = !!saved; };
    cancel.onclick = () => { if (confirm("Discard your changes?")) close(); };
    publish.onclick = async () => {
      const delta = JSON.stringify(editor.getContents());
      if (new Blob([delta]).size > 900000) return note.textContent = " Too large. Please remove a picture or two.";
      publish.disabled = true; note.textContent = " Publishing…";
      try { await setDoc(postRef, { delta, updatedAt: serverTimestamp() }); note.textContent = ""; close(); }
      catch (e) { note.textContent = " Could not publish: " + e.code; }
      publish.disabled = false;
    };
  }
  editor.setContents(saved ?? []);
  panel.hidden = false; bar.hidden = true; view.hidden = true; article.hidden = true;
};

onAuthStateChanged(auth, user => {
  writeBtn.hidden = user?.email !== AUTHOR;
  signBtn.hidden = !!user;
});

document.head.append(add("style", { textContent: `
.ql-toolbar.ql-snow{background:#fff;position:sticky;top:0;z-index:2}
.ql-container.ql-snow{font:inherit}
.ql-editor{min-height:16rem}
.post .ql-container.ql-snow{border:0}
.post .ql-editor{min-height:0;padding:0}
.ql-editor img{max-width:100%}
.ql-editor .ql-video{width:100%;height:auto;aspect-ratio:16/9}
` }));
