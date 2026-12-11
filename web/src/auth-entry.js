import { loadTheme, applyTheme } from "./lib/theme-apply.js";

const gate = document.getElementById("auth-gate");
const shell = document.querySelector(".app-shell");

let auth, db, authApi, firestoreApi, usernameToEmail;
let started = false;

/* 01. Login UI */

function renderLogin() {
    gate.innerHTML = `
        <div class="login-background" aria-hidden="true">
            <video class="login-video" id="login-video"
                   data-src="./assets/login/background.mp4"
                   autoplay muted loop playsinline aria-hidden="true"></video>
        </div>
        <div class="login-overlay" aria-hidden="true"></div>

        <section class="auth-card" aria-labelledby="auth-title">

            <aside class="auth-story">
                <div class="auth-story__content">
                    <div class="auth-brand">
                        <img class="auth-brand__icon"
                             src="./assets/icons/android-chrome-192x192.png" alt="">
                        <div class="auth-brand__text">
                            <span class="auth-brand__name">The Love Of Us.</span>
                            <span class="auth-brand__caption">OUR LITTLE HOME</span>
                        </div>
                    </div>

                    <div class="auth-story__message">
                        <span class="auth-eyebrow">A WORLD OF OUR OWN</span>
                        <h2 class="auth-story__title">Somewhere,<br>just for us.</h2>
                        <p class="auth-story__description">
                            A little place for our ordinary days,
                            our dreams, and everything in between.
                        </p>
                    </div>

                    <div class="auth-story__footer">Love in the little things.</div>
                </div>
            </aside>

            <div class="auth-panel">
                <div class="auth-panel__header">
                    <span class="auth-eyebrow">WELCOME HOME</span>
                    <h1 class="auth-title" id="auth-title">Chào mừng<br>về nhà.</h1>
                    <p class="auth-description">Một góc nhỏ của riêng hai chúng mình.</p>
                </div>

                <form id="login-form" class="auth-form">
                    <label class="auth-field" for="login-username">
                        <span class="auth-label">Tên đăng nhập</span>
                        <div class="auth-input-wrapper">
                            <svg class="auth-input-icon" viewBox="0 0 24 24" fill="none"
                                 stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                                <circle cx="12" cy="8" r="4"/>
                                <path d="M4 21v-2a8 8 0 0 1 16 0v2"/>
                            </svg>
                            <input id="login-username" class="auth-input" type="text"
                                   name="username" autocomplete="username"
                                   autocapitalize="none" spellcheck="false"
                                   placeholder="Username hoặc email"
                                   minlength="3" maxlength="254" required>
                        </div>
                    </label>

                    <div class="auth-field">
                        <label class="auth-label" for="login-password">Mật khẩu</label>
                        <div class="auth-input-wrapper">
                            <svg class="auth-input-icon" viewBox="0 0 24 24" fill="none"
                                 stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                                <rect x="5" y="10" width="14" height="11" rx="2"/>
                                <path d="M8 10V6a4 4 0 0 1 8 0v4"/>
                                <path d="M12 14v3"/>
                            </svg>
                            <input id="login-password" class="auth-input" name="password"
                                   type="password" autocomplete="current-password"
                                   placeholder="Nhập mật khẩu" required>
                            <button id="toggle-password" class="auth-password__toggle"
                                    type="button" aria-controls="login-password"
                                    aria-label="Hiện mật khẩu" aria-pressed="false">Hiện</button>
                        </div>
                    </div>

                    <p id="auth-status" class="auth-status" role="status" aria-live="polite">
                        Đang kết nối…
                    </p>

                    <button id="login-submit" class="auth-submit" type="submit" disabled>
                        Về nhà
                    </button>
                </form>

                <div class="auth-footer">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none"
                         stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                        <rect x="5" y="10" width="14" height="11" rx="2"/>
                        <path d="M8 10V6a4 4 0 0 1 8 0v4"/>
                    </svg>
                    Private space for two.
                </div>
            </div>
        </section>

        <div class="login-page-footer">Made for us, with love.</div>
    `;

    // Video nền chỉ tải khi phù hợp: không tải trên màn nhỏ, chế độ tiết kiệm dữ liệu,
    // mạng chậm hoặc khi người dùng giảm chuyển động. Ảnh nền tĩnh vẫn hiển thị.
    const video = document.getElementById("login-video");
    const connection = navigator.connection;
    const lightweight =
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
        || window.matchMedia("(max-width: 720px)").matches
        || connection?.saveData === true
        || /(^|-)2g$/.test(connection?.effectiveType ?? "");

    if (video) {
        if (lightweight) video.remove();
        else video.src = video.dataset.src;
    }

    // Nút Hiện/Ẩn: aria-label cố định, trạng thái do aria-pressed truyền đạt.
    const password = document.getElementById("login-password");
    const toggle = document.getElementById("toggle-password");

    toggle.addEventListener("click", () => {
        const reveal = password.type === "password";
        password.type = reveal ? "text" : "password";
        toggle.textContent = reveal ? "Ẩn" : "Hiện";
        toggle.setAttribute("aria-pressed", String(reveal));
    });

    document.getElementById("login-form").addEventListener("submit", handleLogin);
}

function setStatus(message, error = false) {
    const status = document.getElementById("auth-status");
    status.textContent = message;
    status.dataset.error = String(error);
}

function setBusy(busy) {
    const form = document.getElementById("login-form");
    for (const element of form.elements) element.disabled = busy;
    document.getElementById("login-submit").textContent = busy ? "Đang kiểm tra…" : "Về nhà";
}

/* 02. Membership authorization (ADR 0006) */

async function verifyMembership(user) {
    if (!user) throw new Error("MEMBER_REQUIRED");

    const memberRef = firestoreApi.doc(db, "members", user.uid);

    // Đọc từ server để không cấp quyền dựa trên cache cũ.
    const snapshot = await firestoreApi.getDocFromServer(memberRef);

    if (!snapshot.exists() || snapshot.data().active !== true) {
        throw new Error("MEMBER_REQUIRED");
    }
    return { ...snapshot.data(), uid: user.uid };
}

/* 03. Authentication errors */

function loginErrorMessage(error) {
    switch (error.code) {
        case "auth/invalid-credential":
        case "auth/wrong-password":
        case "auth/user-not-found":
        case "auth/invalid-email":
            return "Tên đăng nhập hoặc mật khẩu không đúng.";
        case "auth/user-disabled":
            return "Tài khoản này đã bị vô hiệu hóa.";
        case "auth/too-many-requests":
            return "Quá nhiều lần thử. Hãy thử lại sau.";
        case "auth/network-request-failed":
        case "unavailable":
            return "Không kết nối được Firebase. Hãy kiểm tra mạng.";
        case "permission-denied":
            return "Tài khoản chưa được cấp quyền truy cập.";
        default:
            if (error.message === "MEMBER_REQUIRED") {
                return "Tài khoản chưa được cấp quyền truy cập.";
            }
            if (error.message?.startsWith("Username")) return error.message;
            return "Không thể đăng nhập. Hãy kiểm tra lại kết nối.";
    }
}

/* 04. Login */

async function handleLogin(event) {
    event.preventDefault();
    if (!auth || started) return;

    const usernameInput = document.getElementById("login-username");
    const passwordInput = document.getElementById("login-password");
    const username = usernameInput.value;
    const password = passwordInput.value;

    setBusy(true);
    setStatus("Đang xác thực tài khoản…");

    try {
        const email = usernameToEmail(username);
        const credential = await authApi.signInWithEmailAndPassword(auth, email, password);

        passwordInput.value = "";
        setStatus("Đang kiểm tra quyền truy cập…");

        const member = await verifyMembership(credential.user);
        await openApplication(credential.user, member);
    } catch (error) {
        if (auth.currentUser) {
            try {
                await authApi.signOut(auth);
            } catch {
                // Giữ ứng dụng ở trạng thái khóa.
            }
        }
        passwordInput.value = "";
        setStatus(loginErrorMessage(error), true);
        setBusy(false);
    }
}

/* 05. Signed-in user controls */

function mountUserControls(member) {
    const controls = document.createElement("div");
    controls.className = "auth-user";

    const label = document.createElement("div");
    label.className = "auth-user__name";
    // textContent, không bao giờ chèn dữ liệu profile như HTML.
    label.textContent = member.displayName || member.username || "Thành viên";

    const logout = document.createElement("button");
    logout.type = "button";
    logout.className = "ui-btn ui-btn--outline ui-btn--block";
    logout.textContent = "Đăng xuất";

    logout.addEventListener("click", async () => {
        logout.disabled = true;
        logout.textContent = "Đang đăng xuất…";
        try {
            await authApi.signOut(auth);
            shell.hidden = true;
            location.reload();
        } catch {
            logout.disabled = false;
            logout.textContent = "Thử đăng xuất lại";
        }
    });

    controls.append(label, logout);

    // Desktop: sidebar. Mobile: footer của workspace (sidebar footer bị ẩn).
    const mobile = window.matchMedia("(max-width: 720px)").matches;
    const mount = mobile
        ? document.querySelector(".workspace__footer")
        : document.querySelector(".sidebar__footer");

    (mount || shell).append(controls);
}

/* 06. Start the protected application */

async function openApplication(user, member) {
    if (started) return;

    if (auth.currentUser?.uid !== user.uid) throw new Error("MEMBER_REQUIRED");

    started = true;

    // Phát hiện đăng xuất hoặc đổi tài khoản.
    authApi.onAuthStateChanged(auth, currentUser => {
        if (currentUser?.uid !== user.uid) {
            shell.hidden = true;
            document.getElementById("app")?.replaceChildren();
            location.reload();
        }
    });

    mountUserControls(member);

    gate.hidden = true;
    shell.hidden = false;

    try {
        // Ứng dụng chỉ nạp sau khi đã được cấp quyền.
        await import("./main.js");
    } catch (error) {
        shell.hidden = true;
        gate.hidden = false;
        setStatus("Không khởi động được ứng dụng. Hãy tải lại trang.", true);
        throw error;
    }
}

/* 07. Startup */

async function bootstrap() {
    shell.hidden = true;
    gate.hidden = false;

    applyTheme(loadTheme());
    renderLogin();
    setBusy(true);

    try {
        const clientModule = await import("./lib/firebase-client.js");
        usernameToEmail = clientModule.usernameToEmail;

        authApi = await import("https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js");
        firestoreApi = await import("https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js");

        const client = await clientModule.getFirebaseClient();
        auth = client.auth;
        db = client.db;

        // Khôi phục phiên đăng nhập đã có.
        if (auth.currentUser) {
            try {
                const member = await verifyMembership(auth.currentUser);
                await openApplication(auth.currentUser, member);
                return;
            } catch (error) {
                await authApi.signOut(auth);
                setStatus(loginErrorMessage(error), true);
                setBusy(false);
                return;
            }
        }

        setStatus("Nhập tài khoản được cấp để tiếp tục.");
        setBusy(false);
    } catch (error) {
        console.error(error);
        setStatus(
            "Không khởi tạo được kết nối Firebase. Hãy kiểm tra cấu hình và tải lại trang.",
            true
        );
    }
}

bootstrap();
