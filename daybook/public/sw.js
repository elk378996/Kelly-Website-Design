self.addEventListener("push", (event) => {
  let payload = { title: "Daybook", body: "A reminder is ready.", url: "/" };
  try {
    const data = event.data ? event.data.json() : {};
    if (data && typeof data === "object") {
      payload = {
        title: typeof data.title === "string" ? data.title : payload.title,
        body: typeof data.body === "string" ? data.body : payload.body,
        url: typeof data.url === "string" ? data.url : payload.url,
      };
    }
  } catch {
    payload = { title: "Daybook", body: "A reminder is ready.", url: "/" };
  }
  event.waitUntil(self.registration.showNotification(payload.title, { body: payload.body, data: { url: payload.url } }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data && event.notification.data.url ? event.notification.data.url : "/";
  event.waitUntil(self.clients.openWindow(url));
});
