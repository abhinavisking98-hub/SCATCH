const mongoose = require("mongoose");
const config = require("config");
const dbgr = require("debug")("development:mongoose");

const mongoUri =
  process.env.MONGODB_URI || `${config.get("MONGODB_URI")}/scatch`;

mongoose
  .connect(mongoUri)
  .then(() => {
    dbgr("connected");
    console.log("MongoDB connected");
  })
  .catch((err) => {
    dbgr(err);
    console.error("MongoDB connection error:", err.message);
  });

module.exports = mongoose.connection;
