import { initializeApp } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, getDocs, collection, query, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";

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

const AUTHOR = "jkim2252666@gmail.com";
const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const root = document.getElementById("social"), post = root.dataset.post;
const article = document.querySelector("article");
if (article.textContent.includes("Write your text here")) article.hidden = true;
const add = (tag, props) => Object.assign(document.createElement(tag), props);
const isAuthor = () => auth.currentUser?.email === AUTHOR;

const load = (tag, props) => new Promise((ok, fail) => document.head.append(add(tag, { ...props, onload: ok, onerror: fail })));
const cdn = "https://cdn.jsdelivr.net/npm/quill@2.0.3/dist/";
const ready = Promise.all([
  load("link", { rel: "stylesheet", href: cdn + "quill.snow.css" }),
  load("script", { src: cdn + "quill.js" })
]);

let editor, editing = null;

// Signs in if needed; returns the member profile, or null
async function member(msg) {
  if (!auth.currentUser) await signInWithPopup(auth, new GoogleAuthProvider());
  const snap = await getDoc(doc(db, "members", auth.currentUser.uid));
  if (snap.exists()) return snap.data();
  msg.innerHTML = 'Please <a href="../../members.html">join as a member</a> first.';
  return null;
}

function card(ref, data) {
  const id = "p-" + ref.id, url = location.origin + location.pathname + "#" + id;
  const title = data.title || "Untitled", u = encodeURIComponent(url), t = encodeURIComponent(title);
  const el = add("section", { id, className: "entry" });
  el.innerHTML = `<h2></h2><p><small class="date"></small></p><div class="post"><div></div></div>
    <p class="admin"><button class="edit">Edit</button><button class="remove">Delete post</button></p>
    <p><button class="like">♡ Like</button> <span class="count">0</span></p>
    <p class="share">Share:
      <a target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${u}">Facebook</a>
      <a target="_blank" rel="noopener" href="https://share.naver.com/web/shareView?url=${u}&title=${t}">Naver</a>
      <a target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?url=${u}&text=${t}">X</a>
      <a target="_blank" rel="noopener" href="https://www.linkedin.com/sharing/share-offsite/?url=${u}">LinkedIn</a>
      <button class="more">KakaoTalk, Instagram, more…</button></p>
    <h3>Comments</h3><ul class="comments"></ul>
    <textarea rows="3" maxlength="1000" aria-label="Your comment"></textarea>
    <button class="send">Post comment</button><p class="msg" role="status"></p>`;
  const q = s => el.querySelector(s), msg = q(".msg");
  q("h2").textContent = title;
  q(".date").textContent = (data.createdAt ?? data.updatedAt)?.toDate().toLocaleDateString("en-US", { dateStyle: "long" }) ?? "";
  new Quill(q(".post > div"), { theme: "snow", readOnly: true, modules: { toolbar: false } }).setContents(JSON.parse(data.delta));
  q(".admin").hidden = !isAuthor();

  // A link in a post to an .html file in this folder is also shown inside the post
  q(".post").querySelectorAll("a[href]").forEach(a => {
    const file = new URL(a.href, location.href);
    const folder = location.pathname.slice(0, location.pathname.lastIndexOf("/") + 1);
    if (file.origin !== location.origin || !file.pathname.startsWith(folder) || !file.pathname.endsWith(".html")) return;
    const f = document.createElement("iframe");
    f.title = a.textContent;
    f.style.cssText = "width:100%;height:80vh;border:0;background:#fff";
    f.onload = () => f.style.height = f.contentDocument.documentElement.scrollHeight + 40 + "px";
    f.src = file.href;
    q(".post").after(f);
  });

  const likes = collection(ref, "likes"), comments = collection(ref, "comments");
  async function refresh() {
    const me = auth.currentUser?.uid;
    const ids = (await getDocs(likes)).docs.map(d => d.id);
    q(".like").textContent = ids.includes(me) ? "♥ Liked" : "♡ Like";
    q(".count").textContent = ids.length;
    const list = (await getDocs(query(comments, orderBy("at")))).docs.map(d => {
      const c = d.data(), li = add("li", {});
      li.append(add("strong", { textContent: c.name }), add("span", { textContent: c.text }));
      if (c.uid === me || isAuthor()) li.append(add("button", { textContent: "Delete",
        onclick: () => deleteDoc(d.ref).then(refresh).catch(e => msg.textContent = "Could not delete: " + e.code) }));
      return li;
    });
    q(".comments").replaceChildren(...list);
  }
  async function run(button, action) {
    button.disabled = true; msg.textContent = "";
    try { const m = await member(msg); if (m) { await action(m); await refresh(); } }
    catch (e) { msg.textContent = "Something went wrong: " + e.code; }
    button.disabled = false;
  }
  q(".like").onclick = () => run(q(".like"), async () => {
    const mine = doc(likes, auth.currentUser.uid);
    if ((await getDoc(mine)).exists()) await deleteDoc(mine); else await setDoc(mine, { at: serverTimestamp() });
  });
  q(".send").onclick = () => run(q(".send"), async m => {
    const text = q("textarea").value.trim();
    if (!text) return msg.textContent = "Write a comment first.";
    await addDoc(comments, { uid: auth.currentUser.uid, name: m.name, text, at: serverTimestamp() });
    q("textarea").value = "";
  });
  q(".more").onclick = async () => {
    if (navigator.share) return navigator.share({ title, url }).catch(() => {});
    try { await navigator.clipboard.writeText(url); msg.textContent = "Link copied. Paste it into KakaoTalk or Instagram."; }
    catch { msg.textContent = "Copy this address: " + url; }
  };
  q(".edit").onclick = () => openEditor({ ref, data });
  q(".remove").onclick = async () => {
    if (!confirm("Delete this post?")) return;
    try {
      await deleteDoc(ref); await render();
    } catch (e) { msg.textContent = "Could not delete: " + e.code; }
  };
  refresh().catch(e => msg.textContent = "Could not load comments: " + e.code);
  return el;
}

const writeBtn = add("button", { textContent: "✎ Write a new post", hidden: true });
const panel = add("div", { hidden: true });
root.after(writeBtn, panel);

async function render() {
  await ready;
  const session = doc(db, "posts", post);
  const [first, rest] = await Promise.all([getDoc(session), getDocs(query(collection(session, "entries"), orderBy("createdAt")))]);
  const all = rest.docs.map(d => [d.ref, d.data()]);
  if (first.data()?.delta) all.unshift([session, first.data()]);
  if (all.length) article.hidden = true;
  root.replaceChildren(...all.map(([ref, data]) => card(ref, data)));
}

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

async function openEditor(target) {
  if (!isAuthor()) return;
  await ready;
  if (!editor) {
    const title = add("input", { placeholder: "Title", maxLength: 150, className: "title" });
    title.setAttribute("aria-label", "Post title");
    const box = add("div", {}), note = add("span", { role: "status" });
    const publish = add("button", { textContent: "Publish" }), cancel = add("button", { textContent: "Cancel" });
    panel.append(title, box, publish, cancel, note);
    editor = new Quill(box, {
      theme: "snow",
      placeholder: "Write here…",
      modules: { toolbar: {
        container: [[{ header: [2, 3, false] }], ["bold", "italic", "underline"], [{ list: "ordered" }, { list: "bullet" }], ["blockquote", "code-block"], ["link", "image", "video"], ["clean"]],
        handlers: { image: pickImage, video: pickVideo }
      } }
    });
    const close = () => { panel.hidden = true; writeBtn.hidden = !isAuthor(); };
    cancel.onclick = () => { if (confirm("Discard your changes?")) close(); };
    publish.onclick = async () => {
      const data = { title: title.value.trim(), delta: JSON.stringify(editor.getContents()), updatedAt: serverTimestamp() };
      if (!data.title) return note.textContent = " Please enter a title.";
      if (new Blob([data.delta]).size > 900000) return note.textContent = " Too large. Please remove a picture or two.";
      publish.disabled = true; note.textContent = " Publishing…";
      try {
        if (editing) await updateDoc(editing.ref, data);
        else await addDoc(collection(db, "posts", post, "entries"), { ...data, createdAt: serverTimestamp() });
        note.textContent = ""; close(); await render();
      } catch (e) { note.textContent = " Could not publish: " + e.code; }
      publish.disabled = false;
    };
  }
  editing = target;
  panel.querySelector(".title").value = target?.data.title ?? "";
  editor.setContents(target ? JSON.parse(target.data.delta) : []);
  panel.hidden = false; writeBtn.hidden = true;
  panel.scrollIntoView();
}
writeBtn.onclick = () => openEditor(null);

let jumped = false;
onAuthStateChanged(auth, () => {
  if (!isAuthor()) panel.hidden = true;
  writeBtn.hidden = !isAuthor() || !panel.hidden;
  render().then(() => {
    if (!jumped && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    jumped = true;
  }).catch(e => root.textContent = "Could not load posts: " + e.code);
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

document.head.append(add("style", { textContent: `
.entry{border-bottom:3px solid var(--line);padding-bottom:2rem}
input.title{width:100%;font:1.4rem Georgia,serif;padding:.6rem;margin-bottom:.6rem}
.comments{list-style:none;padding:0}
.comments li{border-bottom:1px solid var(--line);padding:.8rem 0;white-space:pre-wrap}
.comments strong{display:block}
` }));

// Keep hidden elements hidden even when a style sets their display
document.head.append(add("style", { textContent: "[hidden]{display:none!important}" }));
