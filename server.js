const path = require("node:path");
const express = require("express");
const routes = require("./src/routes");
const { securityHeaders, createRateLimiter } = require("./src/security");

const app = express();
const PORT = process.env.PORT || 3000;

app.disable("x-powered-by");
app.use(securityHeaders);
app.use("/api", createRateLimiter({ windowMs: 60 * 1000, max: 100 }));
app.use(express.json({ limit: "10kb" }));

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/api", routes);
app.use(express.static(path.join(__dirname, "public")));

app.use((req, res) => {
  res.status(404).json({
    error: { code: "NOT_FOUND", message: "Route not found" },
  });
});

app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      error: { code: "INVALID_JSON", message: "Request body contains invalid JSON" },
    });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({
      error: { code: "PAYLOAD_TOO_LARGE", message: "Request body is too large" },
    });
  }
  console.error(err);
  res.status(500).json({
    error: { code: "SERVER_ERROR", message: "Something went wrong" },
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
