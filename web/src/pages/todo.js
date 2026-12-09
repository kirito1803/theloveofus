
import { esc } from "../lib/html.js";

const pages = {

    calendar: {
        subtitle: "Dành thời gian cho những điều quan trọng.",
        icon: "📅",
        title: "Make time for us.",
        description:
            "Những cuộc hẹn, ngày đặc biệt và kế hoạch nhỏ của hai đứa sẽ được lưu giữ ở đây.",
    },

    counting: {
        subtitle: "Mỗi ngày bên nhau đều có ý nghĩa.",
        icon: "♡",
        title: "All the days with you.",
        description:
            "Một nơi để nhìn lại hành trình đã qua và đếm những ngày chúng mình còn tiếp tục bên nhau.",
    },

    checklist: {
        subtitle: "Cùng nhau chăm sóc cuộc sống chung.",
        icon: "✓",
        title: "Little things, together.",
        description:
            "Từ việc đi chợ, dọn nhà đến những kế hoạch lớn hơn. Mọi thứ sẽ nhẹ nhàng hơn khi có hai người.",
    },

    diary: {
        subtitle: "Những điều bình thường đáng được nhớ.",
        icon: "✎",
        title: "The story of us.",
        description:
            "Một cuốn nhật ký chung cho những bức ảnh, câu chuyện và khoảnh khắc mà chúng mình muốn giữ lại.",
    },

    chat: {
        subtitle: "Một góc nhỏ để nói chuyện với nhau.",
        icon: "✉",
        title: "A little note for you.",
        description:
            "Những lời nhắn ngắn, những câu hỏi vu vơ và những điều chưa kịp nói với người kia.",
    },

    pet: {
        subtitle: "Cùng chăm sóc một người bạn nhỏ.",
        icon: "♧",
        title: "Our little companion.",
        description:
            "Một người bạn đồng hành nhỏ sẽ lớn lên cùng những hoạt động và kỷ niệm của hai đứa.",
    },

    map: {
        subtitle: "Thế giới qua những nơi mình từng đến.",
        icon: "⌖",
        title: "Places we've been.",
        description:
            "Những quán cà phê yêu thích, chuyến đi xa và những địa điểm gắn với câu chuyện của chúng mình.",
    },
};

const fallback = {
    subtitle: "Một góc nhỏ đang được xây dựng.",
    icon: "♡",
    title: "Something lovely is coming.",
    description:
        "Không gian này vẫn đang được chuẩn bị.",
};

export function render({ el, route }) {

    const page = Object.hasOwn(pages, route.key)
        ? pages[route.key]
        : fallback;

    el.innerHTML = `

        <h1>${esc(route.label)}</h1>

        <p class="page-intro">
            ${esc(page.subtitle)}
        </p>

        <section class="placeholder-panel">

            <div class="ui-empty__icon"
                 aria-hidden="true"
                 style="font-size: 32px;">
                ${esc(page.icon)}
            </div>

            <div class="placeholder-panel__title">
                ${esc(page.title)}
            </div>

            <p class="placeholder-panel__description">
                ${esc(page.description)}
            </p>

            <span class="ui-badge">
                Đang phát triển
            </span>

        </section>

    `;
}
