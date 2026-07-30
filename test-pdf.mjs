import { JSDOM } from "jsdom";
const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
global.window = dom.window;
global.document = dom.window.document;
global.Node = dom.window.Node;
global.DOMParser = dom.window.DOMParser;
global.navigator = dom.window.navigator;
global.URL.createObjectURL = () => "blob:test";
global.URL.revokeObjectURL = () => {};

const { generateDeliverablePdf } = await import("./src/lib/deliverable.ts");
try {
  generateDeliverablePdf({
    order_code: "ABC123",
    service_name: "Test Service",
    title: "Test title",
    delivery_body: "<p>Hello <b>world</b></p><ul><li>one</li><li>two</li></ul>",
    price: 10,
    pricing_model: "fixed",
    unit_price: 10,
  });
  console.log("SUCCESS");
} catch (e) {
  console.log("ERROR:", e);
}
