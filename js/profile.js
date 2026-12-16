// 孩子档案：年级和上下册存在本机，不建账号。

import { getProfile, setProfile } from './storage.js';

let wired = false;
let show = null;
const state = { grade: 0, semester: '' };

function paint() {
  document.querySelectorAll('#profile-grades [data-grade]').forEach(btn => {
    btn.classList.toggle('selected', Number(btn.dataset.grade) === state.grade);
  });
  document.querySelectorAll('#profile-semesters [data-semester]').forEach(btn => {
    btn.classList.toggle('selected', btn.dataset.semester === state.semester);
  });
  const saveBtn = document.getElementById('btn-profile-save');
  if (saveBtn) saveBtn.disabled = !(state.grade && state.semester);
}

export function initProfile({ showScreen, onSaved, renderHome }) {
  if (wired) return;
  wired = true;
  show = showScreen;
  const grades = document.getElementById('profile-grades');
  const semesters = document.getElementById('profile-semesters');
  const nameInput = document.getElementById('profile-name');

  grades.querySelectorAll('[data-grade]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.grade = Number(btn.dataset.grade);
      paint();
    });
  });
  semesters.querySelectorAll('[data-semester]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.semester = btn.dataset.semester;
      paint();
    });
  });

  document.getElementById('btn-profile-save').addEventListener('click', () => {
    if (!state.grade || !state.semester) return;
    setProfile({ grade: state.grade, semester: state.semester, displayName: nameInput.value });
    sessionStorage.removeItem('md-profile-skip');
    renderHome();
    onSaved();
  });

  const skip = () => {
    sessionStorage.setItem('md-profile-skip', '1');
    renderHome();
    show('home');
  };
  document.getElementById('btn-profile-skip').addEventListener('click', skip);
  document.getElementById('btn-back-profile').addEventListener('click', skip);
  document.getElementById('btn-open-profile').addEventListener('click', () => openProfile());
}

export function openProfile() {
  const current = getProfile();
  const nameInput = document.getElementById('profile-name');
  if (current) {
    state.grade = current.grade;
    state.semester = current.semester;
    if (nameInput) nameInput.value = current.displayName || '';
  }
  paint();
  show('profile');
}
