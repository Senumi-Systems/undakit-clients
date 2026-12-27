import { headingFont, storefrontLook } from './storefront-look'
import { EngineError, engine, type LifecycleScriptDefinition } from './engine'

export type StorefrontRecord = { name: string; [field: string]: unknown }

const settingsType = 'Storefront Settings'
const productType = 'Storefront Product'
const flowType = 'Customer Flow'
const checkoutAttemptType = 'Checkout Attempt'
const storefrontCustomerType = 'Storefront Customer'

const field = (fieldname: string, fieldtype: string, label: string, extra: Record<string, unknown> = {}) => ({ fieldname, fieldtype, label, ...extra })
const normalizeJson = (value: unknown): unknown => {
  if (typeof value === 'string') {
    try { return normalizeJson(JSON.parse(value) as unknown) } catch { return value }
  }
  if (Array.isArray(value)) return value.map(normalizeJson)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, normalizeJson(item)]))
  return value
}
const jsonArray = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value
  if (typeof value !== 'string') return []
  try { const parsed: unknown = JSON.parse(value); return Array.isArray(parsed) ? parsed : [] } catch { return [] }
}
const sameFlowDefinition = (record: StorefrontRecord, flow: { type: string; title: string; description: string; confirmation: string; response_expectation?: string; fields: unknown[] }, confirmation: string) =>
  record.flow_type === flow.type && record.title === flow.title && record.description === flow.description && record.confirmation === confirmation && record.response_expectation === (flow.response_expectation || '') &&
  JSON.stringify(normalizeJson(record.fields_json)) === JSON.stringify(normalizeJson(flow.fields))

const storefrontDocTypes = [
  {
    name: 'Payment Account', module: 'POS', title_field: 'account_name', search_fields: 'account_name, number',
    fields: [field('account_name', 'Data', 'Account Name', { reqd: true, unique: true, search_index: true, in_list_view: true }), field('account_type', 'Select', 'Account Type', { options: 'Till\nPaybill\nBank\nOther', reqd: true, in_list_view: true }), field('number', 'Data', 'Number', { description: 'Till or Paybill customers pay to.', reqd: true, in_list_view: true }), field('account_reference', 'Data', 'Account Reference', { description: 'Account number customers enter for a Paybill.' }), field('currency', 'Data', 'Currency', { default: 'KES', reqd: true }), field('enabled', 'Check', 'Enabled', { default: '1', in_list_view: true })],
  },
  {
    name: settingsType, module: 'Small Business', title_field: 'business_name', sort_field: 'modified', sort_order: 'DESC',
    public_access: { enabled: true, list: true, read: true, fields: ['business_name', 'storefront_slug', 'business_kind', 'logo', 'cover_image', 'look', 'heading_font', 'brand_color', 'hero_eyebrow', 'hero_title', 'hero_description', 'hero_action', 'catalogue_eyebrow', 'catalogue_title', 'bag_title', 'checkout_title', 'contact_phone', 'contact_email', 'public_policies'], filters: [{ field: 'status', op: 'equals', value: 'published' }], sort_field: 'modified', sort_order: 'DESC', max_limit: 1, cache_max_age: 60 },
    fields: [field('business_name', 'Data', 'Business Name', { reqd: true, in_list_view: true }), field('storefront_slug', 'Data', 'Storefront Slug', { reqd: true, unique: true }), field('business_kind', 'Select', 'Business Type', { options: 'dairy\nbakery\ngeneral', reqd: true, default: 'general' }), field('logo', 'Attach Image', 'Storefront Logo'), field('cover_image', 'Attach Image', 'Storefront Cover Photo'), field('look', 'Select', 'Storefront Look', { options: 'clean\nwarm\nbold', default: 'clean' }), field('heading_font', 'Select', 'Storefront Heading Font', { options: 'modern\nclassic' }), field('brand_color', 'Data', 'Brand Colour'), field('hero_eyebrow', 'Data', 'Storefront Header Eyebrow'), field('hero_title', 'Data', 'Storefront Header Title'), field('hero_description', 'Text', 'Storefront Header Description'), field('hero_action', 'Data', 'Storefront Header Action'), field('catalogue_eyebrow', 'Data', 'Catalogue Eyebrow'), field('catalogue_title', 'Data', 'Catalogue Title'), field('bag_title', 'Data', 'Bag Title'), field('checkout_title', 'Data', 'Checkout Title'), field('contact_phone', 'Data', 'Public Contact Phone'), field('contact_email', 'Data', 'Public Contact Email'), field('public_policies', 'Text', 'Public Policies'), field('payment_account_id', 'Data', 'Private Payment Account'), field('status', 'Select', 'Publication Status', { options: 'draft\npublished\npaused\narchived', default: 'draft' })],
  },
  {
    name: productType, module: 'Small Business', title_field: 'product_name', sort_field: 'sort_order', sort_order: 'ASC',
    public_access: { enabled: true, list: true, read: true, fields: ['product_id', 'product_slug', 'product_name', 'description', 'category', 'brand', 'search_terms', 'customer_terms', 'keywords', 'tags', 'image', 'images_json', 'pack_sizes_json', 'available', 'sort_order'], filters: [{ field: 'status', op: 'equals', value: 'published' }], sort_field: 'sort_order', sort_order: 'ASC', max_limit: 100, cache_max_age: 60 },
    fields: [field('product_id', 'Data', 'Stable Product ID', { reqd: true, unique: true }), field('product_slug', 'Data', 'Product URL Slug'), field('product_name', 'Data', 'Product Name', { reqd: true, in_list_view: true, search_index: true }), field('description', 'Text', 'Product Description'), field('category', 'Data', 'Category'), field('brand', 'Data', 'Brand'), field('search_terms', 'Text', 'Search Terms', { description: 'Words customers use to find this product. Separate terms with commas.' }), field('customer_terms', 'Text', 'Customer Terms'), field('keywords', 'Text', 'Keywords'), field('tags', 'Text', 'Tags'), field('image', 'Attach Image', 'Main Product Image'), field('images_json', 'JSON', 'Product Photos'), field('pack_sizes_json', 'JSON', 'Pack Sizes'), field('available', 'Check', 'Available', { default: '1' }), field('sort_order', 'Int', 'Sort Order', { default: '100' }), field('status', 'Select', 'Publication Status', { options: 'draft\npublished\narchived', default: 'draft' })],
  },
  {
    name: flowType, module: 'Small Business', title_field: 'title', sort_field: 'modified', sort_order: 'DESC',
    public_access: { enabled: true, list: true, read: true, fields: ['flow_id', 'flow_version', 'flow_type', 'title', 'description', 'fields_json', 'confirmation', 'response_expectation'], filters: [{ field: 'status', op: 'equals', value: 'published' }], sort_field: 'modified', sort_order: 'DESC', max_limit: 100, cache_max_age: 60 },
    fields: [field('flow_id', 'Data', 'Stable Flow ID', { reqd: true }), field('flow_version', 'Int', 'Flow Version', { reqd: true, default: '1' }), field('flow_type', 'Select', 'Flow Type', { options: 'product_order\ncustom_request\nbooking\nregistration\nservice_request', reqd: true }), field('title', 'Data', 'Customer Flow Title', { reqd: true, in_list_view: true }), field('description', 'Text', 'Customer Flow Description'), field('fields_json', 'JSON', 'Published Field Definitions', { reqd: true }), field('confirmation', 'Text', 'Customer Confirmation Content'), field('response_expectation', 'Data', 'Reply Expectation'), field('status', 'Select', 'Publication Status', { options: 'draft\npublished\npaused\narchived', default: 'draft' })],
  },
  {
    name: checkoutAttemptType, module: 'Small Business', title_field: 'reference', sort_field: 'modified', sort_order: 'DESC',
    public_access: { enabled: true, allow_create: true, fields: ['name', 'reference', 'amount', 'currency', 'contact_phone', 'purchase_reference', 'payment_status', 'sales_order_id'], create_fields: ['flow_id', 'flow_version', 'cart_json', 'customer_answers_json', 'purchase_token', 'purchase_reference'] },
    fields: [field('reference', 'Data', 'Checkout Reference', { unique: true }), field('purchase_token', 'Data', 'Purchase Group'), field('purchase_reference', 'Data', 'Purchase Reference'), field('flow_id', 'Data', 'Customer Flow', { reqd: true }), field('flow_version', 'Int', 'Customer Flow', { reqd: true }), field('cart_json', 'JSON', 'Submitted Cart', { reqd: true }), field('customer_answers_json', 'JSON', 'Customer Details', { reqd: true }), field('items_json', 'JSON', 'Priced Items'), field('amount', 'Currency', 'Amount'), field('currency', 'Data', 'Currency', { default: 'KES' }), field('contact_name', 'Data', 'Contact Name'), field('contact_phone', 'Data', 'Contact Phone'), field('contact_email', 'Data', 'Contact Email'), field('fulfilment_method', 'Data', 'Fulfilment Method'), field('fulfilment_address', 'Text', 'Fulfilment Address'), field('payment_method_id', 'Data', 'Receiving Method'), field('payment_purpose', 'Data', 'Payment Purpose'), field('provider_reference', 'Data', 'M-Pesa code'), field('payment_status', 'Select', 'Payment Status', { options: 'Awaiting Payment\nPaid\nPayment Failed\nPayment Cancelled\nPayment Expired', default: 'Awaiting Payment', in_list_view: true }), field('sales_order_id', 'Data', 'Sales Order'), field('status', 'Data', 'Status', { default: 'Awaiting Payment' })],
  },
  {
    name: 'Sales Order', module: 'Small Business', title_field: 'reference', sort_field: 'modified', sort_order: 'DESC',
    public_access: { enabled: true, allow_create: false, fields: ['reference'], create_fields: [] },
    fields: [field('reference', 'Data', 'Order Reference', { reqd: true, unique: true, in_list_view: true }), field('purchase_token', 'Data', 'Purchase Group', { unique: true }), field('checkout_attempt_id', 'Data', 'Checkout Attempt', { unique: true }), field('source_record', 'Data', 'Source Record'), field('flow_id', 'Data', 'Customer Flow'), field('flow_version', 'Int', 'Customer Flow'), field('cart_json', 'JSON', 'Submitted Cart'), field('customer_answers_json', 'JSON', 'Customer Details'), field('items_json', 'JSON', 'Purchased Items', { reqd: true }), field('total', 'Currency', 'Total', { reqd: true, in_list_view: true }), field('currency', 'Data', 'Currency', { default: 'KES' }), field('contact_name', 'Data', 'Contact Name', { in_list_view: true }), field('contact_phone', 'Data', 'Contact Phone'), field('contact_email', 'Data', 'Contact Email'), field('customer_id', 'Data', 'Customer'), field('customer_match_status', 'Data', 'Customer Match Status'), field('fulfilment_method', 'Select', 'Fulfilment Method', { options: 'Pickup\nDelivery', in_list_view: true }), field('fulfilment_address', 'Text', 'Delivery Address'), field('payment_status', 'Select', 'Payment Status', { options: 'Pending\nSucceeded\nFailed\nRefunded', default: 'Succeeded', in_list_view: true }), field('assignee', 'Data', 'Assignee'), field('evidence', 'Text', 'Evidence'), field('status', 'Data', 'Status', { default: 'Submitted', in_list_view: true })],
  },
  {
    name: storefrontCustomerType, module: 'Small Business', title_field: 'full_name', sort_field: 'modified', sort_order: 'DESC', search_fields: 'full_name, phone, email',
    fields: [field('customer_key', 'Data', 'Stable Customer Key', { reqd: true, unique: true }), field('full_name', 'Data', 'Customer Name', { in_list_view: true, search_index: true }), field('phone', 'Data', 'Phone Number', { in_list_view: true, search_index: true }), field('phone_normalized', 'Data', 'Normalized Phone'), field('email', 'Data', 'Email Address', { in_list_view: true, search_index: true }), field('email_normalized', 'Data', 'Normalized Email'), field('notes', 'Text', 'Private Customer Notes')],
  },
  {
    name: 'Customer Request', module: 'Small Business', title_field: 'reference', sort_field: 'modified', sort_order: 'DESC',
    public_access: { enabled: true, allow_create: true, fields: ['reference'], create_fields: ['reference', 'flow_id', 'flow_version', 'request_data_json', 'product_context_json'] },
    fields: [field('reference', 'Data', 'Request Reference', { reqd: true, unique: true, in_list_view: true }), field('source_record', 'Data', 'Source Record'), field('flow_id', 'Data', 'Customer Flow', { reqd: true, in_list_view: true }), field('flow_version', 'Int', 'Flow Version', { reqd: true }), field('request_data_json', 'JSON', 'Customer Request Details', { reqd: true }), field('product_context_json', 'JSON', 'Requested Product and Option'), field('customer_name', 'Data', 'Customer Name', { in_list_view: true }), field('customer_phone', 'Data', 'Customer Phone'), field('fulfilment_method', 'Data', 'Pickup or Delivery'), field('fulfilment_address', 'Text', 'Delivery Address'), field('status', 'Select', 'Request Status', { options: 'Awaiting Review\nClarification Requested\nQuoted\nAccepted\nDeclined\nCompleted', default: 'Awaiting Review', in_list_view: true })],
  },
]

let storefrontSetupPromise: Promise<void> | null = null

export function ensureStorefrontDocTypes(): Promise<void> {
  if (!storefrontSetupPromise) {
    storefrontSetupPromise = ensureStorefrontDocTypesOnce().catch((error: unknown) => {
      storefrontSetupPromise = null
      throw error
    })
  }
  return storefrontSetupPromise
}

async function ensureStorefrontDocTypesOnce(): Promise<void> {
  for (const definition of storefrontDocTypes) {
    try {
      await engine.ensureDocType(definition)
    } catch (error) {
      if (error instanceof Error) throw error
      throw new Error(`Could not set up the storefront workspace. Please try again.`)
    }
  }
  await engine.ensureLifecycleScript({ name: 'storefront_sales_order_before_insert_v1', script_type: 'doc_event', doctype: 'Sales Order', event: 'before_insert', priority: 10, timeout_ms: 5000, script: salesOrderBeforeInsert })
  await engine.ensureLifecycleScript({ name: 'storefront_sales_order_customer_link_v1', script_type: 'doc_event', doctype: 'Sales Order', event: 'after_save', priority: 20, timeout_ms: 5000, script: salesOrderCustomerAfterSave })
  await engine.ensureLifecycleScript({ name: 'storefront_customer_request_before_insert_v1', script_type: 'doc_event', doctype: 'Customer Request', event: 'before_insert', priority: 10, timeout_ms: 5000, script: customerRequestBeforeInsert })
  await engine.ensureLifecycleScript({ name: 'storefront_checkout_attempt_before_insert_v1', script_type: 'doc_event', doctype: checkoutAttemptType, event: 'before_insert', priority: 10, timeout_ms: 5000, script: checkoutAttemptBeforeInsert })
  await engine.ensureLifecycleScript({ name: 'storefront_checkout_attempt_after_save_v1', script_type: 'doc_event', doctype: checkoutAttemptType, event: 'after_save', priority: 10, timeout_ms: 5000, script: checkoutAttemptAfterSave })
  await engine.ensureStorefrontCheckoutView()
  // Older checkouts may predate the order-on-submit hook, or their first order
  // creation may have failed. Touch only unlinked attempts so the current
  // after_save hook can create or recover their idempotent Sales Order.
  for (let offset = 0; ; offset += 100) {
    const attempts = await engine.listRecords<StorefrontRecord>(checkoutAttemptType, [], 100, offset, 'creation asc')
    for (const attempt of attempts) {
      if (attempt.sales_order_id) continue
      await engine.updateRecord(checkoutAttemptType, attempt.name, { status: attempt.status || 'Awaiting Payment' })
    }
    if (attempts.length < 100) break
  }
}

const checkoutAttemptBeforeInsert = `
var doc = __undakit_event__.doc;
var flows = undakit.getList("Customer Flow", { filters: { flow_id: doc.flow_id, status: "published" }, orderBy: "name asc", limit: 100 });
var flow = flows.find(function (item) { return Number(item.flow_version) === Number(doc.flow_version) && item.flow_type === "product_order"; });
if (!flow) throw new Error("This product order flow is no longer available.");
var fields = typeof flow.fields_json === "string" ? JSON.parse(flow.fields_json) : flow.fields_json;
var answers = doc.customer_answers_json;
if (typeof answers === "string") answers = JSON.parse(answers);
if (!answers || typeof answers !== "object" || Array.isArray(answers)) throw new Error("Customer details are invalid.");
var declared = {}; for (var f = 0; f < fields.length; f++) declared[fields[f].id] = fields[f];
for (var key in answers) if (!declared[key]) throw new Error("An undeclared customer answer was submitted.");
for (var i = 0; i < fields.length; i++) { var field = fields[i]; var value = answers[field.id]; var visible = !field.visible_when || String(answers[field.visible_when.field_id] || "") === String(field.visible_when.equals); if (!visible) { delete answers[field.id]; continue; } if (field.required && (value === undefined || value === null || String(value).trim() === "")) throw new Error("Complete all required customer details."); if (value !== undefined && value !== null && value !== "" && (typeof value !== "string" || value.length > 4000)) throw new Error("A customer answer is too long or invalid."); if (field.type === "select" && value && !field.options.includes(value)) throw new Error("Choose an available answer."); if (field.type === "email" && value && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(value)) throw new Error("Enter a valid email address."); }
var settings = undakit.getList("Storefront Settings", { filters: { status: "published" }, orderBy: "name asc", limit: 10 })[0];
if (!settings || !settings.payment_account_id) throw new Error("This store is not ready to accept payments.");
var cart = doc.cart_json; if (typeof cart === "string") cart = JSON.parse(cart);
if (!Array.isArray(cart) || cart.length < 1 || cart.length > 50) throw new Error("Your bag is empty or invalid.");
var products = undakit.getList("Storefront Product", { filters: { status: "published" }, orderBy: "name asc", limit: 100 }); var snapshot = []; var total = 0;
for (var n = 0; n < cart.length; n++) { var line = cart[n]; var quantity = Number(line.quantity); if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) throw new Error("Product quantity is invalid."); var product = products.find(function (item) { return item.product_id === line.product_id; }); if (!product || !(product.available === true || Number(product.available) === 1)) throw new Error("A selected product is unavailable."); var packs = typeof product.pack_sizes_json === "string" ? JSON.parse(product.pack_sizes_json) : product.pack_sizes_json; var pack = Array.isArray(packs) ? packs.find(function (item) { return item.id === line.pack_size_id && item.available === true; }) : null; var price = pack ? Number(pack.price) : NaN; if (!pack || !Number.isFinite(price) || price <= 0) throw new Error("A selected pack size is unavailable."); var lineTotal = Math.round(price * quantity * 100) / 100; snapshot.push({ product_id: product.product_id, name: product.product_name, pack_size_id: pack.id, pack_label: pack.label, quantity: quantity, unit_price: price, line_total: lineTotal }); total = Math.round((total + lineTotal) * 100) / 100; }
// Older published flows store the phone question as a text field (often
// contact_phone), while newer flows may declare the phone field type.
// Resolve the contact from the published field definition, so checkout does
// not depend on one specific editor-generated id.
var phoneField = fields.find(function (field) { return field.type === "phone" || ["contact_phone", "phone", "customer_phone", "mobile", "mobile_number", "telephone"].includes(String(field.id || "").toLowerCase()) || /phone|mobile|telephone/i.test(String(field.label || "")); });
var contact = phoneField ? String(answers[phoneField.id] || "").trim() : "";
if (!contact) throw new Error("Enter a phone number for payment.");
var nameField = fields.find(function (field) { return field.id === "contact_name" || /^(your )?name$/i.test(String(field.label || "")) || /customer name/i.test(String(field.label || "")); });
var emailField = fields.find(function (field) { return ["contact_email", "email", "customer_email"].includes(String(field.id || "").toLowerCase()) || /email/i.test(String(field.label || "")); });
var methodField = fields.find(function (field) { return field.id === "delivery_method" && field.type === "select" && Array.isArray(field.options) && field.options.includes("Pickup") && field.options.includes("Delivery"); });
var addressField = fields.find(function (field) { return field.id === "address"; });
var method = methodField ? String(answers[methodField.id] || "") : ""; if (method !== "Pickup" && method !== "Delivery") method = "";
doc.items_json = JSON.stringify(snapshot); doc.customer_answers_json = JSON.stringify(answers); doc.amount = total; doc.currency = "KES"; doc.contact_name = nameField ? String(answers[nameField.id] || "").trim() : ""; doc.contact_phone = contact; doc.contact_email = emailField ? String(answers[emailField.id] || "").trim() : ""; doc.fulfilment_method = method; doc.fulfilment_address = method === "Delivery" && addressField ? String(answers[addressField.id] || "").trim() : ""; doc.payment_method_id = settings.payment_account_id; doc.payment_purpose = "Storefront order"; doc.payment_status = "Awaiting Payment"; doc.status = "Awaiting Payment"; doc.reference = "CHK-" + doc.name;
var purchaseToken = String(doc.purchase_token || "").trim();
if (!/^[A-Za-z0-9_-]{20,100}$/.test(purchaseToken)) throw new Error("The order reference is invalid. Please start checkout again.");
var purchaseReference = String(doc.purchase_reference || "").trim();
if (!/^ORD-[A-Za-z0-9-]{8,80}$/.test(purchaseReference)) throw new Error("The order reference is invalid. Please start checkout again.");
doc.purchase_token = purchaseToken; doc.purchase_reference = purchaseReference;
return { doc: doc };
`

const checkoutAttemptAfterSave = `
var doc = __undakit_event__.doc;
var existing = undakit.getList("Sales Order", { filters: { purchase_token: doc.purchase_token }, orderBy: "name asc", limit: 1 });
if (!existing.length) existing = undakit.getList("Sales Order", { filters: { checkout_attempt_id: doc.name }, orderBy: "name asc", limit: 1 });
var paymentState = doc.payment_status === "Paid" ? "Succeeded" : (doc.payment_status === "Payment Failed" || doc.payment_status === "Payment Cancelled" || doc.payment_status === "Payment Expired") ? "Failed" : "Pending";
var order = existing.length ? existing[0] : null;
if (order) {
if (order.payment_status !== "Succeeded" && order.payment_status !== paymentState) {
    undakit.saveDoc("Sales Order", { name: order.name, payment_status: paymentState, evidence: doc.provider_reference || order.evidence || "" });
  } else if (doc.provider_reference && order.evidence !== doc.provider_reference) {
    undakit.saveDoc("Sales Order", { name: order.name, evidence: doc.provider_reference });
  }
  if (doc.sales_order_id !== order.name) {
    undakit.saveDoc("Checkout Attempt", { name: doc.name, sales_order_id: order.name });
  }
  doc.sales_order_id = order.name;
  return { doc: doc };
}
try {
  order = undakit.createDoc("Sales Order", { reference: doc.purchase_reference || "ORD-" + doc.name, purchase_token: doc.purchase_token, checkout_attempt_id: doc.name, source_record: doc.name, flow_id: doc.flow_id, flow_version: doc.flow_version, cart_json: doc.cart_json, customer_answers_json: doc.customer_answers_json, items_json: doc.items_json, total: doc.amount, currency: doc.currency, contact_name: doc.contact_name || "", contact_phone: doc.contact_phone || "", contact_email: doc.contact_email || "", fulfilment_method: doc.fulfilment_method || "", fulfilment_address: doc.fulfilment_address || "", payment_status: paymentState, evidence: doc.provider_reference || "", status: "Submitted" });
} catch (error) {
  var raced = undakit.getList("Sales Order", { filters: { checkout_attempt_id: doc.name }, orderBy: "name asc", limit: 1 });
  if (!raced.length) throw error;
  order = raced[0];
}
if (order && order.name && doc.sales_order_id !== order.name) {
  undakit.saveDoc("Checkout Attempt", { name: doc.name, sales_order_id: order.name });
}
if (order && order.name) doc.sales_order_id = order.name;
return { doc: doc };
`

const salesOrderBeforeInsert = `
var doc = __undakit_event__.doc;
if (doc.checkout_attempt_id) {
  // The checkout after_save hook creates this order from its already-loaded
  // Checkout Attempt and supplies the order snapshot. Looking the attempt up
  // again here can fail under the nested mutation's row scope and leave paid
  // checkouts without an order.
  if (doc.source_record !== doc.checkout_attempt_id) throw new Error("A valid checkout is required to create this order.");
  if (!doc.items_json || Number(doc.total) <= 0) throw new Error("Checkout order details are incomplete.");
  if (["Pending", "Succeeded", "Failed", "Refunded"].indexOf(doc.payment_status) < 0) doc.payment_status = "Pending";
  doc.status = "Submitted";
  return { doc: doc };
}
var flows = undakit.getList("Customer Flow", { filters: { flow_id: doc.flow_id, status: "published" }, orderBy: "name asc", limit: 100 });
var flow = flows.find(function (item) { return Number(item.flow_version) === Number(doc.flow_version) && item.flow_type === "product_order"; });
if (!flow) throw new Error("This product order flow is no longer available.");
var fields = typeof flow.fields_json === "string" ? JSON.parse(flow.fields_json) : flow.fields_json;
var answers = doc.customer_answers_json || {};
if (typeof answers === "string") answers = JSON.parse(answers);
if (!answers || typeof answers !== "object" || Array.isArray(answers)) throw new Error("Customer details are invalid.");
var declared = {};
for (var f = 0; f < fields.length; f++) declared[fields[f].id] = fields[f];
for (var key in answers) if (!declared[key]) throw new Error("An undeclared customer answer was submitted.");
for (var i = 0; i < fields.length; i++) {
  var field = fields[i]; var value = answers[field.id];
  var visible = !field.visible_when || String(answers[field.visible_when.field_id] || "") === String(field.visible_when.equals);
  if (!visible) { delete answers[field.id]; continue; }
  if (field.required && (value === undefined || value === null || String(value).trim() === "")) throw new Error("Complete all required customer details.");
  if (value === undefined || value === null || value === "") continue;
  if (typeof value !== "string" || value.length > 4000) throw new Error("A customer answer is too long or invalid.");
  if (field.type === "select" && !field.options.includes(value)) throw new Error("Choose an available answer.");
  if (field.type === "date" && (!/^\\d{4}-\\d{2}-\\d{2}$/.test(value) || Number.isNaN(Date.parse(value)))) throw new Error("Enter a valid date.");
  if (field.type === "time" && !/^([01]\\d|2[0-3]):[0-5]\\d(:[0-5]\\d)?$/.test(value)) throw new Error("Enter a valid time.");
  if (field.type === "email" && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(value)) throw new Error("Enter a valid email address.");
}
// The order flow is workspace-editable. Fulfilment fields are optional
// metadata, not a fixed contract: the published field definitions above are
// the source of truth for which answers are required.
var methodField = fields.find(function (field) { return field.id === "delivery_method" && field.type === "select"; });
var method = methodField ? String(answers.delivery_method || "") : "";
if (method !== "Pickup" && method !== "Delivery") method = "";
var addressField = fields.find(function (field) { return field.id === "address"; });
var emailField = fields.find(function (field) { return ["contact_email", "email", "customer_email"].includes(String(field.id || "").toLowerCase()) || /email/i.test(String(field.label || "")); });
var address = addressField ? String(answers.address || "").trim() : "";
var cart = doc.cart_json;
if (typeof cart === "string") cart = JSON.parse(cart);
if (!Array.isArray(cart) || cart.length < 1 || cart.length > 50) throw new Error("Your bag is empty or invalid.");
var products = undakit.getList("Storefront Product", { filters: { status: "published" }, orderBy: "name asc", limit: 100 });
var snapshot = []; var total = 0;
for (var lineIndex = 0; lineIndex < cart.length; lineIndex++) {
  var line = cart[lineIndex]; var quantity = Number(line.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) throw new Error("Product quantity is invalid.");
  var product = products.find(function (item) { return item.product_id === line.product_id; });
  if (!product || !(product.available === true || Number(product.available) === 1)) throw new Error("A selected product is unavailable.");
  var packs = typeof product.pack_sizes_json === "string" ? JSON.parse(product.pack_sizes_json) : product.pack_sizes_json;
  var pack = Array.isArray(packs) ? packs.find(function (item) { return item.id === line.pack_size_id && item.available === true; }) : null;
  var price = pack ? Number(pack.price) : NaN;
  if (!pack || !Number.isFinite(price) || price < 0) throw new Error("A selected pack size is unavailable.");
  var lineTotal = Math.round(price * quantity * 100) / 100;
  snapshot.push({ product_id: product.product_id, name: product.product_name, pack_size_id: pack.id, pack_label: pack.label, quantity: quantity, unit_price: price, line_total: lineTotal });
  total = Math.round((total + lineTotal) * 100) / 100;
}
  doc.items_json = JSON.stringify(snapshot); doc.customer_answers_json = JSON.stringify(answers); doc.total = total; doc.currency = "KES";
doc.contact_name = String(answers.contact_name || "").trim(); doc.contact_phone = String(answers.contact_phone || "").trim(); doc.contact_email = emailField ? String(answers[emailField.id] || "").trim() : "";
doc.fulfilment_method = method; doc.fulfilment_address = method === "Delivery" ? address : "";
doc.payment_status = "Pending"; doc.status = "Submitted"; doc.reference = "ORD-" + doc.name;
return { doc: doc };
`

const salesOrderCustomerAfterSave = `
var order = __undakit_event__.doc;
if (order.customer_id || order.customer_match_status === "needs_review") return { doc: order };
var phone = String(order.contact_phone || "").trim();
var email = String(order.contact_email || "").trim().toLowerCase();
function normalizePhone(value) {
  var digits = String(value || "").replace(/[^0-9]/g, "");
  if (/^0[17][0-9]{8}$/.test(digits)) digits = "254" + digits.slice(1);
  if (/^254[17][0-9]{8}$/.test(digits)) return "+" + digits;
  return digits ? (String(value || "").trim().charAt(0) === "+" ? "+" : "") + digits : "";
}
var phoneKey = normalizePhone(phone);
var emailKey = email;
if (!phoneKey && !emailKey) return { doc: order };
var byPhone = phoneKey ? undakit.getList("Storefront Customer", { filters: { phone_normalized: phoneKey }, orderBy: "name asc", limit: 10 }) : [];
var byEmail = emailKey ? undakit.getList("Storefront Customer", { filters: { email_normalized: emailKey }, orderBy: "name asc", limit: 10 }) : [];
var matches = [];
byPhone.concat(byEmail).forEach(function (customer) { if (!matches.some(function (item) { return item.name === customer.name; })) matches.push(customer); });
if (matches.length > 1) {
  undakit.saveDoc("Sales Order", { name: order.name, customer_match_status: "needs_review" });
  return { doc: order };
}
var customer = matches[0];
if (customer && ((customer.phone_normalized && phoneKey && customer.phone_normalized !== phoneKey) || (customer.email_normalized && emailKey && customer.email_normalized !== emailKey))) {
  undakit.saveDoc("Sales Order", { name: order.name, customer_match_status: "needs_review" });
  return { doc: order };
}
if (!customer) {
  var customerKey = phoneKey ? "phone:" + phoneKey : "email:" + emailKey;
  try {
    customer = undakit.createDoc("Storefront Customer", { customer_key: customerKey, full_name: String(order.contact_name || "").trim(), phone: phone, phone_normalized: phoneKey, email: email, email_normalized: emailKey });
  } catch (error) {
    var racedPhone = phoneKey ? undakit.getList("Storefront Customer", { filters: { phone_normalized: phoneKey }, orderBy: "name asc", limit: 10 }) : [];
    var racedEmail = emailKey ? undakit.getList("Storefront Customer", { filters: { email_normalized: emailKey }, orderBy: "name asc", limit: 10 }) : [];
    var raced = racedPhone.concat(racedEmail).filter(function (item, index, list) { return list.findIndex(function (other) { return other.name === item.name; }) === index; });
    if (raced.length !== 1) throw error;
    customer = raced[0];
  }
} else {
  var updates = { name: customer.name };
  if (!customer.full_name && order.contact_name) updates.full_name = String(order.contact_name).trim();
  if (!customer.phone && phone) updates.phone = phone;
  if (!customer.phone_normalized && phoneKey) updates.phone_normalized = phoneKey;
  if (!customer.email && email) updates.email = email;
  if (!customer.email_normalized && emailKey) updates.email_normalized = emailKey;
  if (Object.keys(updates).length > 1) customer = undakit.saveDoc("Storefront Customer", updates);
}
if (customer && customer.name) undakit.saveDoc("Sales Order", { name: order.name, customer_id: customer.name, customer_match_status: "linked" });
return { doc: order };
`

const customerRequestBeforeInsert = `
var doc = __undakit_event__.doc;
var flows = undakit.getList("Customer Flow", { filters: { flow_id: doc.flow_id, status: "published" }, orderBy: "name asc", limit: 100 });
var flow = flows.find(function (item) { return Number(item.flow_version) === Number(doc.flow_version) && item.flow_type === "custom_request"; });
if (!flow) throw new Error("This request flow is no longer available.");
var fields = typeof flow.fields_json === "string" ? JSON.parse(flow.fields_json) : flow.fields_json;
var answers = doc.request_data_json;
if (typeof answers === "string") answers = JSON.parse(answers);
if (!answers || typeof answers !== "object" || Array.isArray(answers)) throw new Error("Request details are invalid.");
var declared = {};
for (var f = 0; f < fields.length; f++) declared[fields[f].id] = fields[f];
for (var key in answers) if (!declared[key]) throw new Error("An undeclared request answer was submitted.");
for (var i = 0; i < fields.length; i++) {
  var field = fields[i]; var value = answers[field.id];
  var visible = !field.visible_when || String(answers[field.visible_when.field_id] || "") === String(field.visible_when.equals);
  if (!visible) { delete answers[field.id]; continue; }
  if (field.required && (value === undefined || value === null || String(value).trim() === "")) throw new Error("Complete all required request details.");
  if (value === undefined || value === null || value === "") continue;
  if (typeof value !== "string" || value.length > 4000) throw new Error("A request answer is too long or invalid.");
  if (field.type === "select" && !field.options.includes(value)) throw new Error("Choose an available answer.");
  if (field.type === "date" && (!/^\\d{4}-\\d{2}-\\d{2}$/.test(value) || Number.isNaN(Date.parse(value)))) throw new Error("Enter a valid date.");
  if (field.type === "time" && !/^([01]\\d|2[0-3]):[0-5]\\d(:[0-5]\\d)?$/.test(value)) throw new Error("Enter a valid time.");
  if (field.type === "email" && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(value)) throw new Error("Enter a valid email address.");
}
doc.request_data_json = JSON.stringify(answers); doc.customer_name = String(answers.contact_name || "").trim(); doc.customer_phone = String(answers.contact_phone || "").trim();
var methodField = fields.find(function (field) { return field.id === "delivery_method" && field.type === "select"; });
var method = methodField ? String(answers.delivery_method || "") : "";
doc.fulfilment_method = method;
var addressField = fields.find(function (field) { return field.id === "address"; });
doc.fulfilment_address = method === "Delivery" && addressField ? String(answers.address || "").trim() : "";
doc.reference = "REQ-" + doc.name; doc.status = "Awaiting Review";
var context = doc.product_context_json;
if (typeof context === "string") { try { context = JSON.parse(context); } catch (error) { throw new Error("The selected product details are invalid."); } }
if (context && typeof context === "object" && !Array.isArray(context)) {
  var products = undakit.getList("Storefront Product", { filters: { status: "published" }, orderBy: "name asc", limit: 100 });
  var product = products.find(function (item) { return item.product_id === String(context.product_id || ""); });
  var packs = product && (typeof product.pack_sizes_json === "string" ? JSON.parse(product.pack_sizes_json) : product.pack_sizes_json);
  var pack = Array.isArray(packs) && packs.find(function (item) { return item.id === String(context.pack_size_id || ""); });
  if (!product || !pack) throw new Error("This product option is no longer available. Choose another option.");
  doc.product_context_json = JSON.stringify({ product_id: product.product_id, product_name: product.product_name, pack_size_id: pack.id, pack_label: pack.label });
  doc.source_record = product.product_id + ":" + pack.id;
} else if (context) throw new Error("The selected product details are invalid.");
return { doc: doc };
`

export async function loadStorefrontRecords() {
  try { await ensureStorefrontDocTypes() }
  catch (error) {
    // Two windows opening together can collide in Engine's setup check. It is safe to repeat, so try once more.
    if (!(error instanceof EngineError) || error.status < 500) throw error
    await new Promise((resolve) => setTimeout(resolve, 400 + Math.random() * 800))
    await ensureStorefrontDocTypes()
  }
  const [settings, products, flows, paymentAccounts] = await Promise.all([
    engine.listRecords<StorefrontRecord>(settingsType, [], 10),
    engine.listRecords<StorefrontRecord>(productType, [], 100),
    engine.listRecords<StorefrontRecord>(flowType, [], 100),
    engine.listRecords<StorefrontRecord>('Payment Account', [], 100),
  ])
  return { settings, products, flows, paymentAccounts }
}

export async function publishStorefrontRecords(payload: Record<string, unknown> & {
  business_name: string
  slug: string
  business_kind: string
  primary_color: string
  contact_phone: string
  contact_email: string
  hero: { eyebrow: string; title: string; description: string; action: string }
  copy: { catalogue_eyebrow: string; catalogue_title: string; bag_title: string; checkout_title: string }
  payment: { method: 'bank' | 'paybill' | 'till'; bank_name?: string; paybill?: string; account_number?: string; till_number?: string }
  products: Array<{ id: string; name: string; description: string; category?: string; brand?: string; search_terms?: string; image?: string; images?: string[]; available: boolean; packs: Array<{ id: string; label: string; price: string; available: boolean }> }>
  flows: Array<{ id: string; type: string; title: string; description: string; confirmation: string; response_expectation?: string; enabled: boolean; fields: unknown[] }>
}): Promise<string> {
  await ensureStorefrontDocTypes()
  const payment = payload.payment
  let paymentAccountID = ''
  if (payment.method === 'bank') {
    if (!payment.bank_name?.trim() || !payment.paybill?.trim() || !payment.account_number?.trim()) throw new Error('Choose a bank and enter the account number for its Paybill.')
    const accountName = `Storefront · ${payload.business_name.trim()} · ${payment.bank_name.trim()}`
    const existingAccounts = await engine.listRecords<StorefrontRecord>('Payment Account', [], 100)
    const existing = existingAccounts.find((item) => item.name === payload.payment_account_id)
    const fields = { account_name: accountName, account_type: 'Paybill', number: payment.paybill.trim(), account_reference: payment.account_number.trim(), currency: 'KES', enabled: 1 }
    const saved = existing
      ? await engine.updateRecord<StorefrontRecord>('Payment Account', existing.name, fields)
      : await engine.createRecord<StorefrontRecord>('Payment Account', fields, `storefront-payment-${payload.slug}`)
    paymentAccountID = saved.name
  } else if (payment.method === 'paybill') {
    if (!payment.paybill?.trim() || !payment.account_number?.trim()) throw new Error('Enter your Paybill number and the account number customers should use.')
    const accountName = `Storefront Paybill · ${payload.business_name.trim()}`
    const existingAccounts = await engine.listRecords<StorefrontRecord>('Payment Account', [], 100)
    const existing = existingAccounts.find((item) => item.name === payload.payment_account_id)
    const fields = { account_name: accountName, account_type: 'Paybill', number: payment.paybill.trim(), account_reference: payment.account_number.trim(), currency: 'KES', enabled: 1 }
    const saved = existing
      ? await engine.updateRecord<StorefrontRecord>('Payment Account', existing.name, fields)
      : await engine.createRecord<StorefrontRecord>('Payment Account', fields, `storefront-payment-${payload.slug}`)
    paymentAccountID = saved.name
  } else {
    if (!payment.till_number?.trim()) throw new Error('Enter the Till number customers should pay.')
    const accountName = `Storefront Till · ${payload.business_name.trim()}`
    const existingAccounts = await engine.listRecords<StorefrontRecord>('Payment Account', [], 100)
    const existing = existingAccounts.find((item) => item.name === payload.payment_account_id)
    const fields = { account_name: accountName, account_type: 'Till', number: payment.till_number.trim(), account_reference: '', currency: 'KES', enabled: 1 }
    const saved = existing
      ? await engine.updateRecord<StorefrontRecord>('Payment Account', existing.name, fields)
      : await engine.createRecord<StorefrontRecord>('Payment Account', fields, `storefront-payment-${payload.slug}`)
    paymentAccountID = saved.name
  }
  const existingSettings = await engine.listRecords<StorefrontRecord>(settingsType, [], 10)
  const current = existingSettings.find((record) => record.storefront_slug === payload.slug) || existingSettings[0]
  const settings = {
    business_name: payload.business_name,
    storefront_slug: payload.slug,
    business_kind: payload.business_kind,
    logo: payload.logo || '',
    cover_image: payload.cover_image || '',
    look: storefrontLook(payload.look),
    heading_font: headingFont(payload.heading_font, payload.look),
    brand_color: payload.primary_color,
    hero_eyebrow: payload.hero.eyebrow,
    hero_title: payload.hero.title,
    hero_description: payload.hero.description,
    hero_action: payload.hero.action,
    catalogue_eyebrow: payload.copy.catalogue_eyebrow,
    catalogue_title: payload.copy.catalogue_title,
    bag_title: payload.copy.bag_title,
    checkout_title: payload.copy.checkout_title,
    contact_phone: payload.contact_phone.trim(),
    contact_email: payload.contact_email.trim(),
    payment_account_id: paymentAccountID,
    status: 'draft',
  }
  const profile = current
    ? await engine.updateRecord<StorefrontRecord>(settingsType, current.name, settings)
    : await engine.createRecord<StorefrontRecord>(settingsType, settings, `hoja-profile-${payload.slug}`)

  const currentProducts = await engine.listRecords<StorefrontRecord>(productType, [], 100)
  const keepProductIDs = new Set(payload.products.map((product) => product.id))
  for (const product of currentProducts) {
    if (typeof product.product_id === 'string' && !keepProductIDs.has(product.product_id)) {
      await engine.updateRecord(productType, product.name, { status: 'archived' })
    }
  }
  for (const [index, product] of payload.products.entries()) {
    const record = currentProducts.find((item) => item.product_id === product.id)
    const fields = {
      product_id: product.id,
      product_name: product.name,
      description: product.description,
      category: product.category || '',
      brand: product.brand || '',
      search_terms: product.search_terms || '',
      image: product.image || '',
      images_json: product.images?.length ? product.images : product.image ? [product.image] : [],
      pack_sizes_json: product.packs,
      available: product.available ? 1 : 0,
      sort_order: (index + 1) * 10,
      status: 'published',
    }
    if (record) await engine.updateRecord(productType, record.name, fields)
    else await engine.createRecord(productType, fields, `hoja-product-${payload.slug}-${product.id}`)
  }

  const currentFlows = await engine.listRecords<StorefrontRecord>(flowType, [], 100)
  const publishableFlows = payload.flows.filter((flow) => flow.enabled)
  const enabledFlowIDs = new Set(publishableFlows.map((flow) => flow.id))
  for (const old of currentFlows.filter((item) => item.status === 'published' && !enabledFlowIDs.has(String(item.flow_id || '')))) {
    await engine.updateRecord(flowType, old.name, { status: 'archived' })
  }
  for (const flow of publishableFlows) {
    const versions = currentFlows.filter((item) => item.flow_id === flow.id)
    const confirmation = flow.confirmation || (flow.type === 'custom_request' ? 'Your request has been sent for review.' : 'Your order has been received.')
    const responseExpectation = flow.type === 'custom_request' ? String(flow.response_expectation || '').trim().slice(0, 120) : ''
    const latest = [...versions].sort((left, right) => (Number(right.flow_version) || 0) - (Number(left.flow_version) || 0))[0]
    if (latest?.status === 'published' && flow.fields.length > 0 && sameFlowDefinition(latest, flow, confirmation)) {
      for (const duplicate of versions.filter((item) => item.status === 'published' && item.name !== latest.name)) {
        await engine.updateRecord(flowType, duplicate.name, { status: 'archived' })
      }
      continue
    }
    const version = Math.max(0, ...versions.map((item) => Number(item.flow_version) || 0)) + 1
    const fields = {
      flow_id: flow.id,
      flow_version: version,
      flow_type: flow.type,
      title: flow.title,
      description: flow.description,
      fields_json: flow.fields,
      confirmation,
      response_expectation: responseExpectation,
      status: 'published',
    }
    const created = await engine.createRecord<StorefrontRecord>(flowType, fields, `hoja-flow-${payload.slug}-${flow.id}-${version}`)
    for (const old of versions.filter((item) => item.status === 'published')) {
      await engine.updateRecord(flowType, old.name, { status: 'archived' })
    }
    if (!created.name) throw new Error(`Engine did not return a record name for flow “${flow.title}”.`)
  }
  await engine.updateRecord(settingsType, profile.name, { ...settings, status: 'published' })
  return paymentAccountID
}

export type PublicStorefrontRecord = {
  name: string
  business_name?: string
  business_kind?: 'dairy'|'bakery'|'general'
  contact_phone?: string
  contact_email?: string
  brand_color?: string
  hero_eyebrow?: string
  hero_title?: string
  hero_description?: string
  hero_action?: string
  catalogue_eyebrow?: string
  catalogue_title?: string
  bag_title?: string
  checkout_title?: string
  logo?: string
  logo_url?: string
  cover_image?: string
  cover_image_url?: string
  look?: string
  heading_font?: string
  storefront_slug?: string
  product_id?: string
  product_slug?: string
  product_name?: string
  description?: string
  category?: string
  brand?: string
  search_terms?: string|string[]
  customer_terms?: string|string[]
  keywords?: string|string[]
  tags?: string|string[]
  image?: string
  image_url?: string
  images_json?: string|string[]
  pack_sizes_json?: Array<{ id: string; label: string; price: string|number; available: boolean }>
  available?: boolean|number
  flow_id?: string
  flow_version?: number
  flow_type?: 'product_order'|'custom_request'
  title?: string
  fields_json?: Array<Record<string, unknown>>
  confirmation?: string
  response_expectation?: string
}

export async function readPublishedStorefront(): Promise<{ settings: PublicStorefrontRecord; products: PublicStorefrontRecord[]; flows: PublicStorefrontRecord[] }> {
  const [settings, products, flows] = await Promise.all([
    engine.publicRecords<PublicStorefrontRecord>(settingsType, 1),
    engine.publicRecords<PublicStorefrontRecord>(productType, 100),
    engine.publicRecords<PublicStorefrontRecord>(flowType, 100),
  ])
  const profile = settings[0]
  if (!profile?.business_name) throw new Error('This storefront has not been published.')
  return {
    settings: profile,
    products: products.map((record) => ({ ...record, images_json: jsonArray(record.images_json).filter((image): image is string => typeof image === 'string' && Boolean(image)), pack_sizes_json: jsonArray(record.pack_sizes_json) as PublicStorefrontRecord['pack_sizes_json'] })),
    flows: flows.map((record) => ({ ...record, fields_json: jsonArray(record.fields_json) as PublicStorefrontRecord['fields_json'] })),
  }
}
