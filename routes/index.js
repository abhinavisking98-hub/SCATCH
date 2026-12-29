const express = require("express");
const router = express.Router();
const isloggedin = require("../middlewares/isLoggedin");
const productModel = require("../models/product-model");
const userModel = require("../models/user-model");

router.get("/", function (req, res) {
  const error = req.flash("error");
  res.render("index", { error, loggedin: false });
});

router.get("/shop", isloggedin, async function (req, res) {
  const filter = req.query.filter;
  const sortby = req.query.sortby;

  let query = {};
  if (filter === "discount") {
    query.discount = { $gt: 0 };
  }

  let productsQuery = productModel.find(query);
  if (sortby === "newest") {
    productsQuery = productsQuery.sort({ _id: -1 });
  }

  const products = await productsQuery;
  const success = req.flash("success");
  const error = req.flash("error");

  res.render("shop", { products, success, error });
});

router.get("/addtocart/:productid", isloggedin, async function (req, res) {
  const product = await productModel.findById(req.params.productid);
  const stock = Math.max(0, Number(product && product.stock) || 0);
  if (!product || stock <= 0) {
    req.flash("error", "This product is out of stock.");
    return res.redirect("/shop");
  }

  const user = await userModel.findOne({ email: req.user.email });
  const currentQty = (user.cart || []).filter(
    (id) => id.toString() === req.params.productid,
  ).length;

  if (currentQty >= stock) {
    req.flash("error", `Only ${stock} in stock for ${product.name}.`);
    return res.redirect("/shop");
  }

  user.cart.push(req.params.productid);
  await user.save();

  req.flash("success", "Added to cart");
  res.redirect("/shop");
});

router.get("/cart", isloggedin, async function (req, res) {
  const user = await userModel
    .findOne({ email: req.user.email })
    .populate("cart");

  const groupedMap = new Map();
  (user.cart || []).forEach(function (item) {
    if (!item || !item._id) return;
    const key = item._id.toString();
    const stock = Math.max(0, Number(item.stock) || 0);
    const unitPrice = Math.max(
      0,
      (Number(item.price) || 0) - (Number(item.discount) || 0),
    );

    if (!groupedMap.has(key)) {
      groupedMap.set(key, {
        product: item,
        qty: 0,
        maxStock: stock,
        unitPrice,
      });
    }
    const entry = groupedMap.get(key);
    entry.qty = Math.min(entry.maxStock || entry.qty + 1, entry.qty + 1);
  });

  const cartItems = Array.from(groupedMap.values());
  const bill = cartItems.reduce(function (sum, entry) {
    return sum + entry.qty * entry.unitPrice;
  }, 0);

  const success = req.flash("success");
  const error = req.flash("error");

  res.render("cart", { user, cartItems, bill, success, error });
});

router.post("/cart/quantity/:productid", isloggedin, async function (req, res) {
  const product = await productModel.findById(req.params.productid);
  if (!product) {
    return res.status(404).json({ error: "Product not found" });
  }

  const maxStock = Math.max(0, Number(product.stock) || 0);
  let desiredQty = Math.max(0, Math.floor(Number(req.body.qty) || 0));
  if (desiredQty > maxStock) {
    desiredQty = maxStock;
  }

  const user = await userModel.findOne({ email: req.user.email });
  const remaining = (user.cart || []).filter(
    (id) => id.toString() !== req.params.productid,
  );
  for (let i = 0; i < desiredQty; i++) {
    remaining.push(product._id);
  }
  user.cart = remaining;
  await user.save();

  const unitPrice = Math.max(
    0,
    (Number(product.price) || 0) - (Number(product.discount) || 0),
  );

  return res.json({
    qty: desiredQty,
    maxStock,
    netTotal: desiredQty * unitPrice,
  });
});

router.post("/checkout", isloggedin, async function (req, res) {
  const user = await userModel
    .findOne({ email: req.user.email })
    .populate("cart");

  if (!user || !user.cart || user.cart.length === 0) {
    req.flash("error", "Your cart is empty.");
    return res.redirect("/cart");
  }

  const groupedMap = new Map();
  user.cart.forEach(function (item) {
    if (!item || !item._id) return;
    const key = item._id.toString();
    if (!groupedMap.has(key)) {
      groupedMap.set(key, { product: item, qty: 0 });
    }
    groupedMap.get(key).qty += 1;
  });

  const entries = Array.from(groupedMap.values());
  const decremented = [];

  for (const entry of entries) {
    const updated = await productModel.findOneAndUpdate(
      { _id: entry.product._id, stock: { $gte: entry.qty } },
      { $inc: { stock: -entry.qty } },
      { new: true },
    );

    if (!updated) {
      for (const prev of decremented) {
        await productModel.findByIdAndUpdate(prev.productId, {
          $inc: { stock: prev.qty },
        });
      }
      req.flash("error", `Not enough stock for ${entry.product.name}.`);
      return res.redirect("/cart");
    }

    decremented.push({ productId: entry.product._id, qty: entry.qty });
  }

  const orderItems = entries.map(function (entry) {
    const price = Math.max(0, Number(entry.product.price) || 0);
    const discount = Math.min(
      Math.max(0, Number(entry.product.discount) || 0),
      price,
    );
    return {
      product: entry.product._id,
      name: entry.product.name,
      price,
      discount,
      qty: entry.qty,
    };
  });

  const total = orderItems.reduce(function (sum, item) {
    return sum + item.qty * Math.max(0, item.price - item.discount);
  }, 0);

  user.orders = user.orders || [];
  user.orders.unshift({
    items: orderItems,
    total,
    createdAt: new Date(),
  });
  user.cart = [];
  await user.save();

  req.flash("success", "Order placed and added to your purchase history.");
  return res.redirect("/account");
});

router.get("/account", isloggedin, async function (req, res) {
  const user = await userModel.findOne({ email: req.user.email });
  const success = req.flash("success");
  const error = req.flash("error");
  res.render("account", { user, success, error });
});

module.exports = router;
