const jwt = require("jsonwebtoken");
const ownerModel = require("../models/owner-model");

module.exports = async function (req, res, next) {
  const token = req.cookies && req.cookies.ownerToken;
  if (!token) {
    req.flash("error", "Owner login required");
    return res.redirect("/owners/login");
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_KEY);
    const owner = await ownerModel.findById(decoded.id).select("-password");
    if (!owner) {
      req.flash("error", "Owner account not found");
      return res.redirect("/owners/login");
    }
    req.owner = owner;
    next();
  } catch (err) {
    req.flash("error", "Invalid owner session");
    return res.redirect("/owners/login");
  }
};
