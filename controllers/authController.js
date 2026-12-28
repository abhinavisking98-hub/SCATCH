const userModel = require("../models/user-model");
const bcrypt = require("bcrypt");
const { generateToken } = require("../utils/generateToken");

module.exports.registerUser = async function (req, res) {
  try {
    const { email, password, fullname } = req.body;

    const existingUser = await userModel.findOne({ email });
    if (existingUser) {
      req.flash("error", "You already have an account, please login.");
      return res.redirect("/");
    }

    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(password, salt);

    const user = await userModel.create({
      email,
      password: hash,
      fullname,
    });

    const token = generateToken(user);
    res.cookie("token", token, { httpOnly: true });
    return res.redirect("/shop");
  } catch (err) {
    return res.status(500).send(err.message);
  }
};

module.exports.loginUser = async function (req, res) {
  try {
    const { email, password } = req.body;

    const user = await userModel.findOne({ email });
    if (!user) {
      req.flash("error", "Email or Password incorrect");
      return res.redirect("/");
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      req.flash("error", "Email or Password incorrect");
      return res.redirect("/");
    }

    const token = generateToken(user);
    res.cookie("token", token, { httpOnly: true });
    return res.redirect("/shop");
  } catch (err) {
    return res.status(500).send(err.message);
  }
};

module.exports.logout = function (req, res) {
  res.cookie("token", "", { httpOnly: true });
  return res.redirect("/");
};