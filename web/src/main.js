
import { loadConfig } from "./lib/config.js";
import { createDataSource } from "./data/index.js";
import { parseHash } from "./router.js";
import { routes, defaultRoute } from "./routes.js";
import { esc } from "./lib/html.js";
import { initTheme } from "./components/theme-picker.js";

const appEl = document.getElementById("app");
const navEl = document.getElementById("nav");
const pageTitleEl = document.getElementById("page-title");

let seq = 0;

/* =========================================================
   Navigation icons
   ========================================================= */

const icons = {
    home: `
        <path d="m3 10 9-7 9 7"/>
        <path d="M5 9v12h14V9"/>
        <path d="M9 21v-8h6v8"/>
    `,

    finance: `
        <rect x="3" y="5" width="18" height="14" rx="3"/>
        <path d="M16 10h5v4h-5a2 2 0 0 1 0-4Z"/>
        <path d="M3 8h13"/>
    `,

    calendar: `
        <rect x="3" y="5" width="18" height="16" rx="3"/>
        <path d="M16 3v4M8 3v4M3 10h18"/>
        <path d="M8 14h2m4 0h2m-8 3h2"/>
    `,

    counting: `
        <circle cx="12" cy="12" r="9"/>
        <path d="M12 7v5l3 2"/>
    `,

    checklist: `
        <rect x="4" y="4" width="16" height="16" rx="3"/>
        <path d="m8 12 2.5 2.5L16 9"/>
    `,

    diary: `
        <path d="M5 3h14v18H6a3 3 0 0 1-3-3V6a3 3 0 0 1 2-3Z"/>
        <path d="M7 3v18M10 8h6M10 12h6"/>
    `,

    chat: `
        <path d="M20 11.5a8 8 0 0 1-8.5 8A9 9 0 0 1 8 19l-5 2 1.5-5A8 8 0 1 1 20 11.5Z"/>
        <path d="M8 11h.01M12 11h.01M16 11h.01"
              stroke-width="3"/>
    `,

    pet: `
        <ellipse cx="6" cy="9" rx="2" ry="3"/>
        <ellipse cx="10" cy="5" rx="2" ry="3"/>
        <ellipse cx="15" cy="5" rx="2" ry="3"/>
        <ellipse cx="19" cy="9" rx="2" ry="3"/>
        <path d="M7 17c0-3 3-6 5-6s5 3 5 6c0 4-3 3-5 2-2 1-5 2-5-2Z"/>
    `,

    map: `
        <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Z"/>
        <path d="M9 3v15M15 6v15"/>
    `,

    fallback: `
        <circle cx="12" cy="12" r="9"/>
        <path d="M12 8v8M8 12h8"/>
    `,
};

function icon(key) {
    const content = icons[key] ?? icons.fallback;

    return `
        <svg xmlns="http://www.w3.org/2000/svg"
             width="24"
             height="24"
             viewBox="0 0 24 24"
             fill="none"
             stroke="currentColor"
             stroke-width="1.7"
             stroke-linecap="round"
             stroke-linejoin="round"
             aria-hidden="true">
            ${content}
        </svg>
    `;
}

/* =========================================================
   Navigation renderer
   ========================================================= */

function renderNav(activeKey) {

    navEl.innerHTML = Object.entries(routes)
        .map(([key, route]) => {

            const isActive = key === activeKey;

            return `
                <a href="#/${encodeURIComponent(key)}"
                   class="nav-link${route.todo ? " todo" : ""}"
                   ${isActive ? 'aria-current="page"' : ""}>

                    ${icon(key)}

                    <span class="nav-link__label">
                        ${esc(route.label)}
                    </span>

                    ${route.todo
                        ? `
                            <span class="nav-link__status"
                                  title="Đang phát triển">
                            </span>
                            <span class="sr-only">
                                (Đang phát triển)
                            </span>
                        `
                        : ""
                    }

                </a>
            `;
        })
        .join("");

    // Keep the active item visible in the mobile navigation.
    if (window.matchMedia("(max-width: 720px)").matches) {

        const activeLink = navEl.querySelector(
            '[aria-current="page"]'
        );

        if (activeLink) {

            const navRect = navEl.getBoundingClientRect();
            const linkRect = activeLink.getBoundingClientRect();

            if (linkRect.left < navRect.left) {
                navEl.scrollLeft += linkRect.left - navRect.left;
            }

            if (linkRect.right > navRect.right) {
                navEl.scrollLeft += linkRect.right - navRect.right;
            }
        }
    }
}

/* =========================================================
   Page navigation
   ========================================================= */

async function navigate(ctx) {

    const mine = ++seq;

    const { key, params } = parseHash(defaultRoute);

    const route = Object.hasOwn(routes, key)
        ? routes[key]
        : null;

    renderNav(key);

    appEl.dataset.page = key;

    pageTitleEl.textContent =
        route?.label ?? "Không tìm thấy trang";

    document.title = route
        ? `${route.label} · TheLoveOfUs`
        : "TheLoveOfUs";

    if (!route) {

        appEl.innerHTML = `
            <h1>Không tìm thấy trang</h1>

            <p class="muted">
                Trang "${esc(key)}" không tồn tại.
            </p>

            <a class="ui-btn ui-btn--primary"
               href="#/${encodeURIComponent(defaultRoute)}">
                Về trang chính
            </a>
        `;

        appEl.setAttribute("aria-busy", "false");

        return;
    }

    appEl.setAttribute("aria-busy", "true");

    appEl.innerHTML = `
        <p class="muted">Đang tải…</p>
    `;

    try {

        const page = await route.load();

        if (mine !== seq) return;

        // Render into an isolated container so an old
        // asynchronous page cannot overwrite a newer one.
        const pageEl = document.createElement("div");

        pageEl.className = "page-view";

        await page.render({
            el: pageEl,
            params,
            route: {
                key,
                ...route,
            },
            ...ctx,
        });

        if (mine !== seq) return;

        appEl.replaceChildren(pageEl);

        window.scrollTo(0, 0);

    } catch (err) {

        if (mine !== seq) return;

        console.error(err);

        appEl.innerHTML = `
            <p class="error">
                Có lỗi khi tải trang:
                ${esc(err.message)}
            </p>
        `;

    } finally {

        if (mine === seq) {
            appEl.setAttribute("aria-busy", "false");
        }
    }
}

/* =========================================================
   Application startup
   ========================================================= */

async function main() {

    try {

        const config = await loadConfig();

        const data = await createDataSource(config);

        const ctx = {
            config,
            data,
        };

        window.addEventListener(
            "hashchange",
            () => navigate(ctx)
        );

        await navigate(ctx);

    } catch (err) {

        console.error(err);

        appEl.setAttribute("aria-busy", "false");

        appEl.innerHTML = `
            <p class="error">
                Không khởi động được:
                ${esc(err.message)}
            </p>
        `;
    }
}

initTheme();
main();
