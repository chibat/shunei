import { createController, createRouter, type RouterContext } from "remix/router";
import { render } from "remix/spa";
import { get, route } from "remix/routes";
import { App } from "./App";
import { PrivacyPage, TermsPage } from "./Legal";

const routes = route({
  home: get("/"),
  terms: get("/terms"),
  privacy: get("/privacy"),
});

export const router = createRouter({
  middleware: [render()],
  defaultHandler({ render }) {
    return render(<h1>ページが見つかりません。</h1>, { status: 404 });
  },
});

export type AppContext = RouterContext<typeof router>;

declare module "remix" {
  interface RouterTypes {
    context: AppContext;
  }
}

router.map(
  routes,
  createController(routes, {
    actions: {
      home({ render }) {
        return render(<App />);
      },
      terms({ render }) {
        return render(<TermsPage />);
      },
      privacy({ render }) {
        return render(<PrivacyPage />);
      },
    },
  }),
);
