const express = require("express");
const controllers = require("./controllers");
const { createRateLimiter } = require("./security");

const router = express.Router();

const applyLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: Number(process.env.APPLY_RATE_MAX) || 5,
});

router.get("/internships", controllers.listInternships);
router.get("/internships/:id", controllers.getInternship);
router.get("/domains", controllers.listDomains);
router.post("/applications", applyLimiter, controllers.createApplication);

module.exports = router;
