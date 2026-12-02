import { withTimeout } from './lib.js';

// 구글 로그인(토큰 팝업)과 드라이브 올리기. 앱이 만든 폴더·파일만 다루는 권한(drive.file)만 쓴다.
export const CLIENT_ID = '74165928580-lqc2ovf833rghg8h63df6mg2jvb30gus.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com';
export const FOLDER_NAME = '기록 앱';

let gis;
// 팝업은 사용자가 누른 직후에만 열리므로, 구글 스크립트는 앱을 열 때 미리 불러 둔다.
export function preloadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!gis) gis = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = resolve;
    s.onerror = () => { gis = null; reject(new Error('gis_load')); };
    document.head.appendChild(s);
  });
  return gis;
}

// 사용자가 팝업을 닫거나 거부하면 Error('cancelled'), 60초 안에 응답이 없으면 Error('timeout')
export function getAccessToken(clientId = CLIENT_ID) {
  if (!window.google?.accounts?.oauth2) return Promise.reject(new Error('gis_not_ready'));
  return withTimeout(new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: (r) => (r.error ? reject(new Error(r.error === 'access_denied' ? 'cancelled' : r.error)) : resolve(r.access_token)),
      error_callback: (e) => reject(new Error(e && e.type === 'popup_closed' ? 'cancelled' : (e && e.type) || 'error')),
    });
    client.requestAccessToken({ prompt: '' });
  }), 60000, new Error('timeout'));
}

async function call(url, opts, token) {
  const r = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + token, ...((opts && opts.headers) || {}) } });
  if (!r.ok) throw new Error('drive_' + r.status + ': ' + (await r.text()).slice(0, 200));
  return r.json();
}

async function ensureFolder(token, folderId) {
  if (folderId) {
    try {
      const f = await call(`${API}/drive/v3/files/${folderId}?fields=id,trashed`, {}, token);
      if (!f.trashed) return f.id;
    } catch (e) { if (!/^drive_404/.test(e.message)) throw e; }
  }
  const f = await call(`${API}/drive/v3/files?fields=id`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
  }, token);
  return f.id;
}

function multipart(meta, html) {
  const b = 'rec' + Math.random().toString(36).slice(2);
  return {
    type: `multipart/related; boundary=${b}`,
    body: `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
      `--${b}\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n${html}\r\n--${b}--`,
  };
}

// 폴더가 없으면 만들고, 문서가 없으면 새 구글 문서(HTML을 문서로 변환)를 만들고, 있으면 같은 문서 내용을 덮어쓴다.
export async function uploadDoc(token, { folderId, fileId, name, html }) {
  const folder = await ensureFolder(token, folderId);
  if (fileId) {
    try {
      const m = multipart({ name }, html);
      const f = await call(`${API}/upload/drive/v3/files/${fileId}?uploadType=multipart&fields=id,trashed`,
        { method: 'PATCH', headers: { 'Content-Type': m.type }, body: m.body }, token);
      if (!f.trashed) return { folderId: folder, fileId: f.id };
    } catch (e) { if (!/^drive_404/.test(e.message)) throw e; }
  }
  const m = multipart({ name, mimeType: 'application/vnd.google-apps.document', parents: [folder] }, html);
  const f = await call(`${API}/upload/drive/v3/files?uploadType=multipart&fields=id`,
    { method: 'POST', headers: { 'Content-Type': m.type }, body: m.body }, token);
  return { folderId: folder, fileId: f.id };
}

// 시험용: 문서의 글자만 읽어 온다.
export async function readDocText(token, fileId) {
  const r = await fetch(`${API}/drive/v3/files/${fileId}/export?mimeType=text/plain`, { headers: { Authorization: 'Bearer ' + token } });
  if (!r.ok) throw new Error('drive_' + r.status);
  return r.text();
}
