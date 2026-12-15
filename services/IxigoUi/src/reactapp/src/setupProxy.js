// Used only by "npm start" (the CRA dev server): with REACT_APP_PROXY_BASE_PATH=/ixigoui/services the
// app's API calls go to the UI host of the local stack (docker/local), as they do in production.
const { createProxyMiddleware } = require("http-proxy-middleware");

module.exports = function (app) {
  if (process.env.REACT_APP_PROXY_BASE_PATH === "/ixigoui/services") {
    app.use("/ixigoui/services", createProxyMiddleware({ target: "http://localhost:8086", changeOrigin: true }));
  }
};
