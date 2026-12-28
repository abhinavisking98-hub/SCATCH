const express = require("express");
const router = express.Router();
const upload = require("../config/multer-config");
const productModel = require("../models/product-model");
const userModel = require("../models/user-model");
const isOwner = require("../middlewares/isOwner");

function sanitizeNonNegativeInt(val) {
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

function sanitizeDiscount(val, price) {
  const d = sanitizeNonNegativeInt(val);
  return Math.min(d, price);
}

router.post(
  "/create",
  isOwner,
  upload.single("image"),
  async function (req, res) {
    try {
      const { name, price, discount, stock, bgcolor, panelcolor, textcolor } =
        req.body;
      const safePrice = sanitizeNonNegativeInt(price);
      const safeDiscount = sanitizeDiscount(discount, safePrice);
      const safeStock = sanitizeNonNegativeInt(stock);

      await productModel.create({
        image: req.file ? req.file.buffer : undefined,
        name,
        price: safePrice,
        discount: safeDiscount,
        stock: safeStock,
        bgcolor,
        panelcolor,
        textcolor,
      });

      req.flash("success", "Product created successfully.");
      return res.redirect("/owners/admin");
    } catch (err) {
      req.flash("error", err.message);
      return res.redirect("/owners/admin");
    }
  },
);

router.post("/update/:productid", isOwner, async function (req, res) {
  try {
    const { name, price, discount, stock, bgcolor, panelcolor, textcolor } =
      req.body;
    const safePrice = sanitizeNonNegativeInt(price);
    const safeDiscount = sanitizeDiscount(discount, safePrice);
    const safeStock = sanitizeNonNegativeInt(stock);

    await productModel.findByIdAndUpdate(req.params.productid, {
      name,
      price: safePrice,
      discount: safeDiscount,
      stock: safeStock,
      bgcolor,
      panelcolor,
      textcolor,
    });

    req.flash("success", "Product updated.");
    return res.redirect("/owners/admin");
  } catch (err) {
    req.flash("error", err.message);
    return res.redirect("/owners/admin");
  }
});

router.post("/delete/:productid", isOwner, async function (req, res) {
  try {
    await productModel.findByIdAndDelete(req.params.productid);
    await userModel.updateMany({}, { $pull: { cart: req.params.productid } });

    req.flash("success", "Product deleted.");
    return res.redirect("/owners/admin");
  } catch (err) {
    req.flash("error", err.message);
    return res.redirect("/owners/admin");
  }
});

module.exports = router;
