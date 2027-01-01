import { h } from "vue";
import { type Theme, withBase } from "vitepress";
import DefaultTheme from "vitepress/theme";
import "./homeVideo.css";

const homeVideo = () =>
  h("div", { class: "home-video" }, [
    h("video", {
      src: withBase("/trip.mp4"),
      width: 2560,
      height: 1600,
      autoplay: true,
      muted: true,
      loop: true,
      playsinline: true,
      controls: true,
      "aria-label": "An agent finds an apartment in its browser and makes a trip budget in a spreadsheet",
    }),
  ]);

export default {
  extends: DefaultTheme,
  Layout: () => h(DefaultTheme.Layout, null, { "home-features-before": homeVideo }),
} satisfies Theme;
