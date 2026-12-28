const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const ownerModel = require("../models/owner-model");
const productModel = require("../models/product-model");
const userModel = require("../models/user-model");
const isOwner = require("../middlewares/isOwner");

router.post("/create", async function (req, res) {
  if (process.env.NODE_ENV !== "development") {
    return res
      .status(403)
      .send("Owner creation is disabled outside development.");
  }

  const owners = await ownerModel.find();
  if (owners.length > 0) {
    return res
      .status(503)
      .send("You don't have permission to create a new owner.");
  }

  const { fullname, email, password } = req.body;
  const salt = await bcrypt.genSalt(10);
  const hash = await bcrypt.hash(password, salt);

  const createdOwner = await ownerModel.create({
    fullname,
    email,
    password: hash,
  });

  return res.status(201).send(createdOwner);
});

router.get("/login", function (req, res) {
  const error = req.flash("error");
  res.render("owner-login", { error, loggedin: false });
});

router.post("/login", async function (req, res) {
  const { email, password } = req.body;
  const owner = await ownerModel.findOne({ email });
  if (!owner) {
    req.flash("error", "Invalid owner credentials");
    return res.redirect("/owners/login");
  }

  const match = await bcrypt.compare(password, owner.password);
  if (!match) {
    req.flash("error", "Invalid owner credentials");
    return res.redirect("/owners/login");
  }

  const token = jwt.sign(
    { id: owner._id, role: "owner" },
    process.env.JWT_KEY,
    { expiresIn: "1d" },
  );

  res.cookie("ownerToken", token, { httpOnly: true, sameSite: "lax" });
  return res.redirect("/owners/admin");
});

router.get("/logout", function (req, res) {
  res.clearCookie("ownerToken");
  return res.redirect("/owners/login");
});

router.get("/admin", isOwner, async function (req, res) {
  const success = req.flash("success");
  const error = req.flash("error");

  const [products, users] = await Promise.all([
    productModel.find().sort({ _id: -1 }),
    userModel.find().populate("cart"),
  ]);

  const productStatsMap = {};
  products.forEach(function (p) {
    productStatsMap[p._id.toString()] = {
      name: p.name,
      price: Number(p.price) || 0,
      orderedQty: 0,
      cartQty: 0,
    };
  });

  const customerActivity = users.map(function (u) {
    const cartCounts = {};
    (u.cart || []).forEach(function (item) {
      if (!item || !item._id) return;
      const id = item._id.toString();
      cartCounts[id] = cartCounts[id] || { name: item.name, qty: 0 };
      cartCounts[id].qty += 1;
      if (productStatsMap[id]) productStatsMap[id].cartQty += 1;
    });

    const orderedCounts = {};
    (u.orders || []).forEach(function (order) {
      (order.items || []).forEach(function (item) {
        const id = item.product ? item.product.toString() : item.name;
        orderedCounts[id] = orderedCounts[id] || { name: item.name, qty: 0 };
        orderedCounts[id].qty += 1;
        if (productStatsMap[id]) productStatsMap[id].orderedQty += 1;
      });
    });

    return {
      fullname: u.fullname,
      email: u.email,
      totalOrders: (u.orders || []).length,
      cartItems: Object.values(cartCounts),
      orderedItems: Object.values(orderedCounts),
    };
  });

  const productStats = Object.values(productStatsMap);

  res.render("createproducts", {
    success,
    error,
    products,
    productStats,
    customerActivity,
    loggedin: false,
  });
});

module.exports = router;
