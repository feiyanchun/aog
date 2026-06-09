// ============================================================
//  航材租赁系统 - 登录页逻辑
// ============================================================

// ============================================================
//  1. 生成随机验证码（字母+数字，排除易混淆字符）
// ============================================================
const CHARSET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function generateCaptcha() {
    let code = '';
    for (let i = 0; i < 4; i++) {
        code += CHARSET[Math.floor(Math.random() * CHARSET.length)];
    }
    return code;
}

let currentCaptcha = generateCaptcha();

function renderCaptcha() {
    const box = document.getElementById('captchaBox');
    // 每个字符随机旋转 ±15deg，增加识别难度（防机器）
    const spans = currentCaptcha.split('').map(ch => {
        const rot = (Math.random() - 0.5) * 30;
        return `<span style="display:inline-block;transform:rotate(${rot}deg);color:hsl(${Math.random()*360},60%,35%)">${ch}</span>`;
    }).join('');
    box.innerHTML = spans;
}

// 点击刷新
document.getElementById('captchaBox').addEventListener('click', function () {
    currentCaptcha = generateCaptcha();
    renderCaptcha();
});

// 首次渲染
renderCaptcha();

// ============================================================
//  2. 表单提交校验
// ============================================================
const form = document.getElementById('loginForm');
const errorEl = document.getElementById('errorMsg');

form.addEventListener('submit', function (e) {
    e.preventDefault();

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value.trim();
    const captchaInput = document.getElementById('captchaInput').value.trim().toUpperCase();

    // 清空旧错误
    errorEl.style.display = 'none';

    // 校验非空
    if (!username) {
        showError('请输入账号');
        return;
    }
    if (!password) {
        showError('请输入密码');
        return;
    }
    if (!captchaInput) {
        showError('请输入验证码');
        return;
    }
    if (captchaInput !== currentCaptcha) {
        showError('验证码错误，请重新输入');
        refreshCaptcha();
        return;
    }

    // 模拟登录成功（实际应发 Ajax）
    // 存储用户名供仪表盘显示
    sessionStorage.setItem('loggedUser', username);
    window.location.href = 'dashboard.html';
});

function showError(msg) {
    errorEl.textContent = msg;
    errorEl.style.display = 'block';
}

function refreshCaptcha() {
    currentCaptcha = generateCaptcha();
    renderCaptcha();
    document.getElementById('captchaInput').value = '';
}

// ============================================================
//  3. 仪表盘：显示登录用户名
// ============================================================
const displayUser = document.getElementById('displayUser');
if (displayUser) {
    const loggedUser = sessionStorage.getItem('loggedUser') || '用户';
    displayUser.textContent = loggedUser;
}

// ============================================================
//  4. 按回车键自动跳转焦点（仅登录页）
// ============================================================
const inputs = [
    document.getElementById('username'),
    document.getElementById('password'),
    document.getElementById('captchaInput'),
];
inputs.forEach((inp, idx) => {
    inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && idx < inputs.length - 1) {
            e.preventDefault();
            inputs[idx + 1].focus();
        }
    });
});
