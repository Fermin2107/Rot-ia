/* eslint-disable no-restricted-globals */
// Service worker de Rotia: la app abre sin señal (app shell precacheada) y el
// último clima consultado queda disponible offline. Los datos del campo se
// cachean en la app (localStorage), no acá, porque dependen de la sesión.
import { clientsClaim } from "workbox-core";
import { ExpirationPlugin } from "workbox-expiration";
import { precacheAndRoute, createHandlerBoundToURL } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import { NetworkFirst } from "workbox-strategies";

clientsClaim();
precacheAndRoute(self.__WB_MANIFEST);

const fileExtensionRegexp = /[^/?]+\.[^/]+$/;
registerRoute(({ request, url }) => {
  if (request.mode !== "navigate") return false;
  if (url.pathname.startsWith("/_")) return false;
  if (url.pathname.match(fileExtensionRegexp)) return false;
  return true;
}, createHandlerBoundToURL(`${process.env.PUBLIC_URL}/index.html`));

registerRoute(
  ({ url }) => url.origin === "https://api.open-meteo.com",
  new NetworkFirst({
    cacheName: "clima",
    networkTimeoutSeconds: 6,
    plugins: [new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 7 * 24 * 3600 })],
  }),
);

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});
