import { createRouter, createWebHistory } from "vue-router";
import Home from "../views/Home.vue";

const routes = [
  {
    path: "/",
    name: "Home",
    component: Home,
  },
  // LINK COMPARTILHADO. meta.shared: SEM A BARRA E OS ATALHOS DO EDITOR
  {
    path: "/s/:token",
    name: "Shared",
    component: () => import("../views/Shared.vue"),
    meta: { shared: true },
  },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
});

export default router;
