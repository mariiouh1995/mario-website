import type { VercelRequest, VercelResponse } from "@vercel/node";
import fs from "node:fs";
import path from "node:path";
import { deflateSync, inflateSync } from "node:zlib";
import nodemailer from "nodemailer";
import { google } from "googleapis";
import * as crm from "./crm-db.js";

type CrmCustomer = any;
type CustomerStatus = crm.CustomerStatus;
type InquiryStatus = crm.InquiryStatus;
type CustomerDocument = any;
type InspirationLink = any;
type ServiceItem = any;
type AddOnRequest = any;
type CrmOffer = crm.CrmOffer;

function setCors(res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-admin-password");
}

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function moneyNumber(value: unknown) {
  const raw = normalizeString(value);
  if (!raw) return 0;
  const stripped = raw.replace(/[^\d,.]/g, "");
  if (!stripped) return 0;
  const lastComma = stripped.lastIndexOf(",");
  const lastDot = stripped.lastIndexOf(".");
  let normalized = stripped;
  if (lastComma >= 0 && lastDot >= 0) {
    const decimal = lastComma > lastDot ? "," : ".";
    const thousands = decimal === "," ? "." : ",";
    normalized = stripped.replace(new RegExp(`\\${thousands}`, "g"), "").replace(decimal, ".");
  } else if (lastComma >= 0 || lastDot >= 0) {
    const separator = lastComma >= 0 ? "," : ".";
    const parts = stripped.split(separator);
    const fraction = parts[parts.length - 1] || "";
    normalized = fraction.length > 0 && fraction.length <= 2 ? `${parts.slice(0, -1).join("")}.${fraction}` : parts.join("");
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatEuro(value: number) {
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(value);
}

function ensureAdmin(req: VercelRequest, res: VercelResponse) {
  const configured = process.env.ADMIN_PASSWORD;
  if (!configured) {
    res.status(500).json({ error: "ADMIN_PASSWORD not configured" });
    return false;
  }
  const provided = normalizeString(req.headers["x-admin-password"]) || normalizeString(req.body?.password);
  if (provided !== configured) {
    res.status(401).json({ error: "Unauthorized" });
    return false;
  }
  return true;
}

function createTransport() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === "true",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    tls: { minVersion: 'TLSv1.2' },
  });
}

const MARIO_LOGO_URL = process.env.MARIO_MAIL_LOGO_URL || "https://ik.imagekit.io/r2yqrg6np/68e54b92f722d45170d60f24_Logo%20MS.svg";

function ensureMarioSignature(body: string) {
  return body.replace(/\n{0,2}\{signature\}\s*/gi, "").trim();
}

function mailHtml(body: string) {
  const escaped = body
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br/>");

  return `
    <div style="font-family:'Helvetica Neue',Arial,sans-serif;max-width:620px;margin:0 auto;color:#24211f;background:#fff">
      <div style="padding:34px 20px 26px;text-align:center;border-bottom:1px solid #ece8e2">
        <img src="https://ik.imagekit.io/r2yqrg6np/68e54b92f722d45170d60f24_Logo%20MS.svg" alt="Mario Schubert Photography" style="height:38px" />
      </div>
      <div style="padding:34px 24px;font-size:15px;line-height:1.75;color:#4d4944">${escaped}</div>
      <div style="padding:22px 24px;border-top:1px solid #ece8e2;color:#8f8880;font-size:12px;line-height:1.6;text-align:center">
        Mario Schubert Photography<br/>
        Hauning 30a, 6306 Söll<br/>
        servus@marioschub.com · marioschub.com
      </div>
    </div>
  `;
}

function marioMailHtml(body: string) {
  const escaped = body
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br/>");

  return `
    <div style="margin:0;padding:28px 14px;background:#f4f0eb">
      <div style="font-family:'Helvetica Neue',Arial,sans-serif;max-width:640px;margin:0 auto;color:#24211f;background:#fff;border:1px solid #ece8e2;border-radius:14px;overflow:hidden">
        <div style="padding:34px 24px 26px;text-align:center;border-bottom:1px solid #ece8e2;background:#f8f5f0">
          <span style="display:inline-block;background:#ffffff;border:1px solid #ece8e2;border-radius:12px;padding:10px 16px">
            <img src="${MARIO_LOGO_URL}" alt="Mario Schubert" style="display:block;height:44px;max-width:220px" />
          </span>
          <p style="margin:14px 0 0;color:#8f8880;font-size:12px;letter-spacing:2px;text-transform:uppercase">Fotografie und Video</p>
        </div>
        <div style="padding:36px 28px 30px;font-size:15px;line-height:1.78;color:#4d4944">${escaped}</div>
        <div style="padding:24px 28px 28px;border-top:1px solid #ece8e2;background:#faf8f5;color:#6f6860;font-size:12px;line-height:1.7">
          <table role="presentation" style="width:100%;border-collapse:collapse">
            <tr>
              <td style="vertical-align:top;width:92px;padding-right:18px">
                <img src="${MARIO_LOGO_URL}" alt="MS" style="width:74px;max-width:74px" />
              </td>
              <td style="vertical-align:top">
                <p style="margin:0 0 5px;color:#24211f;font-size:14px;font-weight:700">Mario Schubert</p>
                <p style="margin:0 0 12px">Fotografie und Video<br/>Tirol &amp; Bayern</p>
                <p style="margin:0">
                  AT: <a href="tel:+4367763681543" style="color:#4d4944;text-decoration:none">+43 67763681543</a><br/>
                  DE: <a href="tel:+4915155338029" style="color:#4d4944;text-decoration:none">+49 151 5533 8029</a><br/>
                  Mail: <a href="mailto:servus@marioschub.com" style="color:#4d4944;text-decoration:none">servus@marioschub.com</a><br/>
                  Web: <a href="https://www.marioschub.com" style="color:#4d4944;text-decoration:none">www.marioschub.com</a><br/>
                  WhatsApp: <a href="https://wa.me/4915155338029" style="color:#4d4944;text-decoration:none">https://wa.me/4915155338029</a><br/>
                  Instagram: <a href="https://instagram.com/marioschub" style="color:#4d4944;text-decoration:none">@marioschub</a>
                </p>
              </td>
            </tr>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderInquiryTemplate(template: string, inquiry: { name: string; brideName?: string; email: string }) {
  const firstName = inquiry.brideName || inquiry.name.split(/[ &]+/)[0] || inquiry.name || "du";
  return template
    .replaceAll("{firstName}", firstName)
    .replaceAll("{name}", inquiry.name || "")
    .replaceAll("{email}", inquiry.email || "")
    .replaceAll("{signature}", "");
}

function getDriveCredentials() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_SERVICE_ACCOUNT_DRIVE;
  if (!raw) throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is not configured");
  try {
    const credentials = JSON.parse(raw);
    if (credentials.private_key) credentials.private_key = credentials.private_key.replace(/\\n/g, "\n");
    return credentials;
  } catch {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON");
  }
}

function driveAuth() {
  const clientId = normalizeString(process.env.GOOGLE_CLIENT_ID);
  const clientSecret = normalizeString(process.env.GOOGLE_CLIENT_SECRET);
  const refreshToken = normalizeString(process.env.GOOGLE_REFRESH_TOKEN);
  if (clientId && clientSecret && refreshToken) {
    const auth = new google.auth.OAuth2(clientId, clientSecret);
    auth.setCredentials({ refresh_token: refreshToken });
    return auth;
  }

  const credentials = getDriveCredentials();
  return new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/drive"],
  });
}

function driveClient() {
  return google.drive({ version: "v3", auth: driveAuth() });
}

async function driveAccessToken() {
  const auth = driveAuth();
  const client = "getClient" in auth ? await auth.getClient() : auth;
  const token = await client.getAccessToken();
  const accessToken = typeof token === "string" ? token : token?.token;
  if (!accessToken) throw new Error("Google Drive access token could not be created");
  return accessToken;
}

async function ensureCustomerDriveFolder(customer: CrmCustomer) {
  const rootFolderId = normalizeString(process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID);
  if (!rootFolderId) throw new Error("GOOGLE_DRIVE_ROOT_FOLDER_ID is not configured");
  if (customer.driveFolderId) return customer.driveFolderId;

  const drive = driveClient();
  const folderName = `${customer.name || "Kunde"} - ${customer.id}`;
  const created = await drive.files.create({
    requestBody: {
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
      parents: [rootFolderId],
    },
    supportsAllDrives: true,
    fields: "id",
  });
  const folderId = created.data.id;
  if (!folderId) throw new Error("Google Drive folder could not be created");
  await crm.upsertCustomer({ ...customer, driveFolderId: folderId });
  return folderId;
}

async function uploadBufferToDrive(input: { folderId: string; fileName: string; mimeType: string; buffer: Buffer }) {
  const drive = driveClient();
  const created = await drive.files.create({
    requestBody: { name: input.fileName, parents: [input.folderId] },
    media: { mimeType: input.mimeType, body: Buffer.from(input.buffer) as any },
    supportsAllDrives: true,
    fields: "id, webViewLink",
  });
  const fileId = created.data.id;
  if (!fileId) throw new Error("Google Drive file could not be created");
  await drive.permissions.create({ fileId, supportsAllDrives: true, requestBody: { type: "anyone", role: "reader" } });
  const file = await drive.files.get({ fileId, supportsAllDrives: true, fields: "webViewLink" });
  return { fileId, url: file.data.webViewLink || created.data.webViewLink || "" };
}

function upsertDocument(customer: CrmCustomer, document: CustomerDocument) {
  const documents = customer.documents || [];
  const index = documents.findIndex((item: CustomerDocument) => item.id === document.id);
  if (index >= 0) return documents.map((item: CustomerDocument) => (item.id === document.id ? document : item));
  return [...documents, document];
}

async function deleteDriveFile(fileId?: string) {
  if (!fileId) return;
  try {
    await driveClient().files.delete({ fileId, supportsAllDrives: true });
  } catch (error: any) {
    if (error?.code !== 404) throw error;
  }
}

function customerMailRecipients(customer: CrmCustomer) {
  return [customer.email, customer.secondaryEmail].map(normalizeString).filter(Boolean);
}

async function getPortalCustomer(req: VercelRequest) {
  const token = normalizeString(req.body?.token) || normalizeString(req.query.token);
  const password = normalizeString(req.body?.password) || normalizeString(req.query.password);
  if (!token || !password) throw new Error("Portal token and password are required");
  const customer = await crm.getCustomerByToken(token);
  if (!customer || !customer.portalEnabled || password !== customer.portalPassword) throw new Error("Falsches Passwort");
  return customer;
}

async function createDriveUploadSession(customer: CrmCustomer, input: { title: string; kind: string; documentId: string; fileName: string; mimeType: string }) {
  const folderId = await ensureCustomerDriveFolder(customer);
  const accessToken = await driveAccessToken();
  const uploadResponse = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,webViewLink", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": input.mimeType,
    },
    body: JSON.stringify({ name: input.fileName, parents: [folderId] }),
  });
  if (!uploadResponse.ok) {
    const detail = await uploadResponse.text();
    throw new Error(`Google Drive upload session failed: ${detail || uploadResponse.statusText}`);
  }
  const uploadUrl = uploadResponse.headers.get("location");
  if (!uploadUrl) throw new Error("Google Drive upload session did not return an upload URL");
  return { uploadUrl, folderId, document: input };
}

async function uploadDriveChunk(input: { uploadUrl: string; mimeType: string; contentBase64: string; start: number; end: number; total: number }) {
  if (!input.uploadUrl.startsWith("https://www.googleapis.com/upload/drive/v3/files")) throw new Error("Invalid Google Drive upload URL");
  if (!input.contentBase64 || !Number.isFinite(input.start) || !Number.isFinite(input.end) || !Number.isFinite(input.total)) {
    throw new Error("chunk upload payload is incomplete");
  }

  const buffer = Buffer.from(input.contentBase64, "base64");
  const uploadResponse = await fetch(input.uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": input.mimeType,
      "Content-Length": String(buffer.length),
      "Content-Range": `bytes ${input.start}-${input.end - 1}/${input.total}`,
    },
    body: buffer,
  });
  if (uploadResponse.status === 308) return { done: false };
  const data = await uploadResponse.json().catch(async () => ({ error: { message: await uploadResponse.text().catch(() => "") } }));
  if (!uploadResponse.ok) throw new Error(data?.error?.message || "Google Drive chunk upload failed");
  return { done: true, fileId: data.id };
}

async function finishDriveDocumentUpload(customer: CrmCustomer, input: { title: string; kind: string; documentId: string; fileName: string; mimeType: string; fileId: string }) {
  const existingDoc = (customer.documents || []).find((item: CustomerDocument) => item.id === input.documentId);
  if (existingDoc?.driveFileId && existingDoc.driveFileId !== input.fileId) await deleteDriveFile(existingDoc.driveFileId);
  const folderId = customer.driveFolderId || (await ensureCustomerDriveFolder(customer));
  const drive = driveClient();
  await drive.permissions.create({ fileId: input.fileId, supportsAllDrives: true, requestBody: { type: "anyone", role: "reader" } });
  const file = await drive.files.get({ fileId: input.fileId, supportsAllDrives: true, fields: "webViewLink" });
  const url = file.data.webViewLink || "";
  const document = { id: input.documentId, kind: input.kind, title: input.title, url, driveFileId: input.fileId, fileName: input.fileName, mimeType: input.mimeType, uploadedAt: new Date().toISOString() };
  const saved = await crm.upsertCustomer({
    ...customer,
    driveFolderId: folderId,
    documents: upsertDocument(customer, document),
    offerUrl: input.kind === "offer" ? url : customer.offerUrl,
    contractUrl: input.kind === "contract" ? url : customer.contractUrl,
    invoiceUrl: input.kind === "invoice" ? url : customer.invoiceUrl,
  });
  return { customer: saved, document };
}

function normalizeRequestedServices(items: unknown): ServiceItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((item: any) => ({
      id: normalizeString(item?.id) || crm.createId("addon_item"),
      name: normalizeString(item?.name),
      price: normalizeString(item?.price),
      type: "custom",
    }))
    .filter((item) => item.name);
}

function normalizeWeddingTimeline(items: unknown) {
  if (!Array.isArray(items)) return [];
  return items
    .map((item: any) => ({
      id: normalizeString(item?.id) || crm.createId("timeline"),
      time: normalizeString(item?.time),
      title: normalizeString(item?.title),
    }))
    .filter((item) => item.time || item.title);
}

function textValue(value: unknown) {
  if (value === null || value === undefined) return "";
  return typeof value === "string" ? value.trim() : String(value).trim();
}

function safeJsonParse<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function normalizeOfferItems(items: unknown) {
  const parsedItems = typeof items === "string" ? safeJsonParse<unknown>(items, []) : items;
  if (!Array.isArray(parsedItems)) return [];
  return parsedItems
    .map((item: any) => ({
      id: textValue(item?.id) || crm.createId("offer_item"),
      name: textValue(item?.name ?? item?.title ?? item?.label ?? item?.packageName),
      description: textValue(item?.description ?? item?.details ?? item?.note),
      quantity: textValue(item?.quantity ?? item?.qty) || "1",
      unitPrice: textValue(item?.unitPrice ?? item?.price ?? item?.amount ?? item?.value),
    }))
    .filter((item) => item.name);
}

function calculateOfferTotal(offer: Partial<CrmOffer>) {
  const itemTotal = normalizeOfferItems(offer.items || []).reduce((sum, item) => sum + moneyNumber(item.quantity || "1") * moneyNumber(item.unitPrice), 0);
  const travel = offer.travelKm ? moneyNumber(offer.travelKm) * moneyNumber(offer.travelRate || "0.60") : 0;
  const discount = moneyNumber(offer.discountAmount || "");
  return Math.max(itemTotal + travel - discount, 0);
}

function servicePrice(service: any, catalog: crm.ServiceCatalogItem[]) {
  const direct = normalizeString(service?.price || service?.unitPrice || service?.amount || service?.value);
  if (direct) return direct;
  const match = catalog.find((item) => item.id === service?.id || normalizeString(item.name).toLowerCase() === normalizeString(service?.name || service?.title || service?.label).toLowerCase());
  return match?.price || "";
}

function serviceDescription(service: any, catalog: crm.ServiceCatalogItem[]) {
  const direct = normalizeString(service?.description || service?.note || service?.details);
  if (direct) return direct;
  const match = catalog.find((item) => item.id === service?.id || normalizeString(item.name).toLowerCase() === normalizeString(service?.name || service?.title || service?.label).toLowerCase());
  return match?.description || "";
}

function serviceName(service: any) {
  return normalizeString(service?.name || service?.title || service?.label || service?.packageName || service?.id);
}

function defaultOfferValidUntil() {
  const date = new Date();
  date.setDate(date.getDate() + 14);
  return date.toISOString().slice(0, 10);
}

function sourceServices(source: any, sourceType: "customer" | "inquiry") {
  const groups = sourceType === "customer"
    ? [source?.bookedServices, source?.customServices, source?.services, source?.selectedPackages]
    : [source?.selectedPackages, source?.bookedServices, source?.customServices, source?.services];
  return groups.flatMap((group) => Array.isArray(group) ? group : []);
}

function offerFromSource(source: CrmCustomer | crm.CrmInquiry, sourceType: "customer" | "inquiry", catalog: crm.ServiceCatalogItem[] = []) {
  const services = sourceServices(source, sourceType);
  const items = services
    .map((service: ServiceItem) => ({
      id: crm.createId("offer_item"),
      name: serviceName(service),
      description: serviceDescription(service, catalog),
      quantity: "1",
      unitPrice: servicePrice(service, catalog),
    }))
    .filter((item) => item.name);
  if (!items.length && sourceType === "inquiry" && moneyNumber((source as crm.CrmInquiry).estimatedTotal) > 0) {
    items.push({ id: crm.createId("offer_item"), name: "Individuelles Angebot", description: "Leistungen laut Anfrage", quantity: "1", unitPrice: (source as crm.CrmInquiry).estimatedTotal });
  }
  return {
    sourceType,
    sourceId: source.id,
    customerId: sourceType === "customer" ? source.id : "",
    inquiryId: sourceType === "inquiry" ? source.id : "",
    customerName: source.name || "",
    email: source.email || "",
    eventDate: source.eventDate || "",
    validUntil: defaultOfferValidUntil(),
    title: "Persönliches Angebot",
    introText: "Servus ihr Lieben,\n\nauf Basis eurer Anfrage habe ich euch ein persönliches Angebot zusammengestellt. Schaut in Ruhe drüber. Wenn alles passt, könnt ihr es direkt bestätigen - und wenn ihr noch etwas ändern möchtet, schreibt mir einfach kurz eure Wünsche dazu.",
    notes: "Alle Preise verstehen sich inklusive der jeweils gültigen Umsatzsteuer. Fahrtkosten können je nach Location separat ausgewiesen werden.",
    items,
    travelKm: "",
    travelRate: "0.60",
    discountLabel: "",
    discountAmount: "",
  };
}

async function offerItemsFromLinkedSource(offer: Partial<CrmOffer>) {
  const catalog = await crm.getServiceCatalog();
  const customerId = normalizeString(offer.customerId || (offer.sourceType === "customer" ? offer.sourceId : ""));
  if (customerId) {
    const customer = await crm.getCustomer(customerId);
    if (customer) return normalizeOfferItems(offerFromSource(customer as any, "customer", catalog).items);
  }

  const inquiryId = normalizeString(offer.inquiryId || (offer.sourceType === "inquiry" ? offer.sourceId : ""));
  if (inquiryId) {
    const inquiry = (await crm.listInquiries()).find((item) => item.id === inquiryId);
    if (inquiry) return normalizeOfferItems(offerFromSource(inquiry as any, "inquiry", catalog).items);
  }

  return [];
}

async function prepareOfferForPdf(base: CrmOffer, input?: Partial<CrmOffer>) {
  const merged = { ...base, ...(input || {}) };
  let items = normalizeOfferItems(input && Object.prototype.hasOwnProperty.call(input, "items") ? input.items : merged.items);
  if (!items.length) items = await offerItemsFromLinkedSource(merged);
  const prepared = { ...merged, items };
  return crm.upsertOffer({ ...prepared, total: String(calculateOfferTotal(prepared)) });
}

function escapePdfText(value: string) {
  return normalizeString(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapText(value: string, max = 72) {
  const lines: string[] = [];
  for (const paragraph of String(value || "").split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    let line = "";
    for (const word of words) {
      if ((line + " " + word).trim().length > max) {
        if (line) lines.push(line);
        line = word;
      } else {
        line = `${line} ${word}`.trim();
      }
    }
    if (line) lines.push(line);
    if (!words.length) lines.push("");
  }
  return lines;
}

function pdfText(value: unknown) {
  return escapePdfText(String(value || "")
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
    .replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue")
    .replace(/ß/g, "ss").replace(/€/g, "EUR")
    .replace(/[“”]/g, "\"").replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-"));
}

function pdfMoney(value: number, currency = false) {
  const formatted = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  return currency ? `${formatted} EUR` : formatted;
}

type PdfCommand = string;

function drawText(x: number, y: number, value: unknown, size = 10, font = "F1"): PdfCommand {
  return `BT /${font} ${size} Tf ${x} ${y} Td (${pdfText(value)}) Tj ET`;
}

function drawRightText(x: number, y: number, value: unknown, size = 10, font = "F1"): PdfCommand {
  const length = pdfText(value).length;
  const width = length * size * 0.48;
  return drawText(Math.max(30, x - width), y, value, size, font);
}

function drawLine(x1: number, y1: number, x2: number, y2: number, width = 0.45): PdfCommand {
  return `q ${width} w ${x1} ${y1} m ${x2} ${y2} l S Q`;
}

function makePdf(commands: PdfCommand[]) {
  const content = commands.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>",
    `<< /Length ${Buffer.byteLength(content, "utf8")} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "utf8");
}

type PdfImage = { width: number; height: number; data: Buffer };

function pdfWinAnsiHex(value: unknown) {
  const bytes: number[] = [];
  for (const char of String(value || "")) {
    const code = char.codePointAt(0) || 0;
    if (code <= 0x7f) {
      bytes.push(code);
      continue;
    }
    const mapped: Record<string, number> = {
      "€": 0x80,
      "„": 0x84,
      "…": 0x85,
      "†": 0x86,
      "‡": 0x87,
      "ˆ": 0x88,
      "‰": 0x89,
      "Š": 0x8a,
      "‹": 0x8b,
      "Œ": 0x8c,
      "Ž": 0x8e,
      "‘": 0x91,
      "’": 0x92,
      "“": 0x93,
      "”": 0x94,
      "•": 0x95,
      "–": 0x96,
      "—": 0x97,
      "˜": 0x98,
      "™": 0x99,
      "š": 0x9a,
      "›": 0x9b,
      "œ": 0x9c,
      "ž": 0x9e,
      "Ÿ": 0x9f,
    };
    bytes.push(mapped[char] ?? (code <= 0xff ? code : 0x3f));
  }
  return Buffer.from(bytes).toString("hex").toUpperCase();
}

function drawUnicodeText(x: number, y: number, value: unknown, size = 10, font = "F1"): PdfCommand {
  return `BT /${font} ${size} Tf ${x} ${y} Td <${pdfWinAnsiHex(value)}> Tj ET`;
}

function drawUnicodeRightText(x: number, y: number, value: unknown, size = 10, font = "F1"): PdfCommand {
  const width = String(value || "").length * size * 0.48;
  return drawUnicodeText(Math.max(30, x - width), y, value, size, font);
}

function drawPdfImage(name: string, x: number, y: number, width: number, height: number): PdfCommand {
  return `q ${width} 0 0 ${height} ${x} ${y} cm /${name} Do Q`;
}

function decodePngForPdf(buffer: Buffer): PdfImage | null {
  if (buffer.toString("hex", 0, 8) !== "89504e470d0a1a0a") return null;
  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  let bitDepth = 0;
  const idat: Buffer[] = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      if (data[12] !== 0) return null;
    }
    if (type === "IDAT") idat.push(data);
    if (type === "IEND") break;
    offset += length + 12;
  }
  if (!width || !height || bitDepth !== 8 || ![2, 6].includes(colorType)) return null;
  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const raw = inflateSync(Buffer.concat(idat));
  const pixels = Buffer.alloc(height * stride);
  let src = 0;
  for (let row = 0; row < height; row += 1) {
    const filter = raw[src++];
    const rowStart = row * stride;
    for (let col = 0; col < stride; col += 1) {
      const left = col >= channels ? pixels[rowStart + col - channels] : 0;
      const up = row > 0 ? pixels[rowStart + col - stride] : 0;
      const upLeft = row > 0 && col >= channels ? pixels[rowStart + col - stride - channels] : 0;
      const value = raw[src++];
      let predict = 0;
      if (filter === 1) predict = left;
      if (filter === 2) predict = up;
      if (filter === 3) predict = Math.floor((left + up) / 2);
      if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        predict = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      }
      pixels[rowStart + col] = (value + predict) & 255;
    }
  }
  const rgb = Buffer.alloc(width * height * 3);
  for (let i = 0, j = 0; i < pixels.length; i += channels, j += 3) {
    const alpha = channels === 4 ? pixels[i + 3] / 255 : 1;
    rgb[j] = Math.round(pixels[i] * alpha + 255 * (1 - alpha));
    rgb[j + 1] = Math.round(pixels[i + 1] * alpha + 255 * (1 - alpha));
    rgb[j + 2] = Math.round(pixels[i + 2] * alpha + 255 * (1 - alpha));
  }
  return { width, height, data: deflateSync(rgb) };
}

function readSignatureImage(): PdfImage | null {
  try {
    const file = path.join(process.cwd(), "public", "assets", "mario-signature.png");
    return fs.existsSync(file) ? decodePngForPdf(fs.readFileSync(file)) : null;
  } catch {
    return null;
  }
}

function makePdfWithImages(commands: PdfCommand[], image?: PdfImage | null) {
  const content = commands.join("\n");
  const hasImage = Boolean(image);
  const contentObjectNumber = hasImage ? 8 : 7;
  const xObject = hasImage ? " /XObject << /Sig 7 0 R >>" : "";
  const objects: Array<string | Buffer> = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >>${xObject} >> /Contents ${contentObjectNumber} 0 R >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>",
  ];
  if (image) {
    objects.push(Buffer.concat([
      Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${image.data.length} >>\nstream\n`, "utf8"),
      image.data,
      Buffer.from("\nendstream", "utf8"),
    ]));
  }
  objects.push(`<< /Length ${Buffer.byteLength(content, "utf8")} >>\nstream\n${content}\nendstream`);
  let pdf = Buffer.from("%PDF-1.4\n", "utf8");
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf = Buffer.concat([pdf, Buffer.from(`${index + 1} 0 obj\n`, "utf8"), Buffer.isBuffer(object) ? object : Buffer.from(object, "utf8"), Buffer.from("\nendobj\n", "utf8")]);
  });
  const xref = pdf.length;
  let tail = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { tail += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  tail += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.concat([pdf, Buffer.from(tail, "utf8")]);
}

function renderOfferPdf(offer: CrmOffer) {
  const commands: PdfCommand[] = [];
  const signature = readSignatureImage();
  const left = 36;
  const right = 560;
  let y = 806;

  commands.push(drawUnicodeText(360, y, "mario", 26, "F3"));
  commands.push(drawUnicodeText(423, y + 1, "schubert", 22, "F2"));
  commands.push(drawUnicodeText(420, y - 14, "p h o t o g r a p h y", 8, "F1"));
  y = 746;
  commands.push(drawUnicodeRightText(right, y, `Innsbruck, den ${new Date().toLocaleDateString("de-DE")}`, 10, "F2"));

  y = 718;
  const greeting = (offer.introText || "").trim()
    ? wrapText(offer.introText, 86)
    : [`Servus ${offer.customerName || "ihr Lieben"},`, "herzlichen Glückwunsch zu eurer bevorstehenden Hochzeit!", "Hiermit übersende ich euch euer individuelles Angebot."];
  greeting.slice(0, 5).forEach((line) => {
    commands.push(drawUnicodeText(left, y, line, 10, line.toLowerCase().startsWith("servus") ? "F2" : "F1"));
    y -= 15;
  });

  y -= 2;
  commands.push(drawLine(left, y, right, y, 0.55));
  y -= 17;
  commands.push(drawUnicodeText(left, y, "L E I S T U N G", 11, "F2"));
  commands.push(drawUnicodeRightText(right, y, "S U M M E", 11, "F2"));
  y -= 10;
  commands.push(drawLine(left, y, right, y, 0.55));
  y -= 22;

  const itemTotal = normalizeOfferItems(offer.items || []).reduce((sum, item) => sum + moneyNumber(item.quantity || "1") * moneyNumber(item.unitPrice), 0);
  for (const item of normalizeOfferItems(offer.items || [])) {
    const amount = moneyNumber(item.quantity || "1") * moneyNumber(item.unitPrice);
    commands.push(drawUnicodeText(left, y, item.name.endsWith(":") ? item.name : `${item.name}:`, 10, "F2"));
    commands.push(drawUnicodeRightText(right, y, pdfMoney(amount), 10, "F1"));
    y -= 13;
    const description = item.description || `${item.quantity || "1"} x ${pdfMoney(moneyNumber(item.unitPrice), true)}`;
    for (const line of wrapText(description, 74).slice(0, 3)) {
      commands.push(drawUnicodeText(left, y, line, 9.5, "F1"));
      y -= 12;
    }
    y -= 4;
    commands.push(drawLine(left, y, right, y, 0.35));
    y -= 18;
  }

  const travel = offer.travelKm ? moneyNumber(offer.travelKm) * moneyNumber(offer.travelRate || "0.60") : 0;
  commands.push(drawUnicodeText(left, y, "Anfahrt ab Innsbruck", 10, "F2"));
  commands.push(drawUnicodeRightText(right, y, offer.travelKm ? pdfMoney(travel) : "inklusive", 10, "F1"));
  y -= 14;
  commands.push(drawLine(left, y, right, y, 0.55));
  y -= 22;

  const sum = itemTotal + travel;
  const discount = moneyNumber(offer.discountAmount || "");
  commands.push(drawUnicodeText(388, y, "S U M M E", 11, "F2"));
  commands.push(drawUnicodeRightText(right, y, pdfMoney(sum, true), 11, "F1"));
  y -= 24;
  if (discount > 0) {
    commands.push(drawLine(left, y + 12, right, y + 12, 0.3));
    commands.push(drawUnicodeText(292, y, offer.discountLabel || "R A B A T T", 10, "F2"));
    commands.push(drawUnicodeRightText(right, y, `-${pdfMoney(discount, true)}`, 10, "F1"));
    y -= 24;
  }
  commands.push(drawLine(left, y + 12, right, y + 12, 0.3));
  commands.push(drawUnicodeText(380, y, "G E S A M T", 11, "F2"));
  commands.push(drawUnicodeRightText(right, y, pdfMoney(Math.max(sum - discount, 0), true), 11, "F2"));
  y -= 28;
  commands.push(drawLine(left, y + 12, right, y + 12, 0.3));

  const noteY = Math.min(y - 26, 214);
  y = noteY;
  const validUntil = offer.validUntil ? new Date(`${offer.validUntil}T00:00:00`) : null;
  const validUntilText = validUntil && !Number.isNaN(validUntil.getTime()) ? validUntil.toLocaleDateString("de-DE") : "dem angegebenen Datum";
  const notes = [
    `Angebotsgültigkeit: Dieses Angebot ist gültig bis zum ${validUntilText}.`,
    "Datumssicherung: Eine verbindliche Reservierung erfolgt erst nach Unterzeichnung eines separaten Mietvertrags.",
    "Hinweis zur Mehrwertsteuer: Gemäß § 6 Abs. 1 Z 27 UStG erfolgt keine Ausweisung der Umsatzsteuer.",
    offer.notes || "",
  ].filter(Boolean);
  notes.flatMap((note) => wrapText(note, 92)).slice(0, 7).forEach((line) => {
    const [label, ...rest] = line.split(":");
    if (rest.length && label.length < 32) {
      commands.push(drawUnicodeText(left, y, `${label}:`, 9, "F2"));
      commands.push(drawUnicodeText(left + Math.min(150, label.length * 5.2 + 8), y, rest.join(":").trim(), 9, "F1"));
    } else {
      commands.push(drawUnicodeText(left, y, line, 9, "F1"));
    }
    y -= 12;
  });

  y = 102;
  commands.push(drawUnicodeText(left, y, "Kreative Grüße", 9.5, "F1"));
  if (signature) {
    commands.push(drawPdfImage("Sig", left - 4, y - 54, 150, 54));
  } else {
    commands.push(drawUnicodeText(left, y - 34, "Mario Schubert", 26, "F3"));
  }
  commands.push(drawUnicodeText(left, y - 58, "Mario Schubert", 9, "F1"));
  commands.push(drawUnicodeRightText(right, y - 8, "Mario Schubert Foto- und Videografie", 9, "F1"));
  commands.push(drawUnicodeRightText(right, y - 21, "Hauning 30a, 6306 Söll", 9, "F1"));
  commands.push(drawUnicodeRightText(right, y - 34, "Tel. +43 67763681543", 9, "F1"));
  commands.push(drawUnicodeRightText(right, y - 47, "servus@marioschub.com", 9, "F1"));
  commands.push(drawUnicodeRightText(right, y - 60, "www.marioschub.com", 9, "F1"));

  return makePdfWithImages(commands, signature);
}

async function sendOfferNotification(offer: CrmOffer) {
  if (!process.env.SMTP_USER) return;
  const body = [
    "Servus Mario,",
    "",
    `${offer.customerName || "Ein Kunde"} hat auf ein Angebot reagiert.`,
    "",
    `Status: ${offer.status}`,
    offer.responseMessage ? `Nachricht:\n${offer.responseMessage}` : "",
    "",
    "Du findest das Angebot im Admin unter Angebote.",
  ].filter(Boolean).join("\n");
  await createTransport().sendMail({
    from: `"Mario Website" <${process.env.SMTP_USER}>`,
    to: process.env.MARIO_NOTIFICATION_EMAIL || process.env.SMTP_USER,
    subject: `Angebot ${offer.status}: ${offer.customerName || "Kunde"}`,
    html: mailHtml(body),
    text: body,
  });
}

async function sendAddOnRequestNotification(customer: CrmCustomer, request: AddOnRequest) {
  if (!process.env.SMTP_USER) return;
  const items = (request.items || []).map((item: ServiceItem) => `- ${item.name}${item.price ? ` (${item.price} EUR)` : ""}`).join("\n");
  const body = [
    "Servus Mario,",
    "",
    `${customer.name || "Ein Kunde"} möchte zusätzliche Leistungen buchen:`,
    "",
    items || "- Keine Details",
    request.message ? `\nNachricht:\n${request.message}` : "",
    "",
    "Du findest die Anfrage direkt im Kundenprofil im Admin.",
  ].filter(Boolean).join("\n");
  await createTransport().sendMail({
    from: `"Mario Website" <${process.env.SMTP_USER}>`,
    to: process.env.MARIO_NOTIFICATION_EMAIL || process.env.SMTP_USER,
    subject: `Neue Leistungsanfrage: ${customer.name || "Kunde"}`,
    html: mailHtml(body),
    text: body,
  });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();

  const action = normalizeString(req.query.action) || normalizeString(req.body?.action);

  try {
    if (action === "portal") {
      const token = normalizeString(req.query.token);
      const password = normalizeString(req.query.password);
      if (!token) return res.status(400).json({ error: "token is required" });
      const customer = await crm.getCustomerByToken(token);
      if (!customer) return res.status(404).json({ error: "Portal not found" });
      if (!customer.portalEnabled) return res.status(404).json({ error: "Portal not published" });
      if (!password) return res.status(200).json({ requiresPassword: true, workflow: crm.WORKFLOW });
      if (password !== customer.portalPassword) return res.status(401).json({ requiresPassword: true, error: "Falsches Passwort" });
      const serviceCatalog = await crm.getServiceCatalog();
      const offers = (await crm.listOffers()).filter((offer) => offer.customerId === customer.id && offer.status !== "entwurf");
      return res.status(200).json({ customer, offers, workflow: crm.WORKFLOW, serviceCatalog: serviceCatalog.filter((item) => item.active !== false) });
    }

    if (req.method === "POST" && action === "portal-inspiration-links") {
      const customer = await getPortalCustomer(req);
      const links = Array.isArray(req.body?.inspirationLinks) ? req.body.inspirationLinks : [];
      const inspirationLinks = links
        .map((item: InspirationLink) => ({
          id: normalizeString(item.id) || crm.createId("insp"),
          title: normalizeString(item.title) || "Inspiration",
          url: normalizeString(item.url),
        }))
        .filter((item: InspirationLink) => item.url);
      const saved = await crm.upsertCustomer({ ...customer, inspirationLinks });
      return res.status(200).json({ customer: saved });
    }

    if (req.method === "POST" && action === "portal-wedding-timeline") {
      const customer = await getPortalCustomer(req);
      const weddingTimeline = normalizeWeddingTimeline(req.body?.weddingTimeline);
      const saved = await crm.upsertCustomer({ ...customer, weddingTimeline });
      return res.status(200).json({ customer: saved });
    }

    if (req.method === "POST" && action === "portal-add-on-request") {
      const customer = await getPortalCustomer(req);
      const items = normalizeRequestedServices(req.body?.items);
      const message = normalizeString(req.body?.message);
      if (items.length === 0) return res.status(400).json({ error: "Bitte mindestens eine Leistung auswählen" });
      const request: crm.AddOnRequest = {
        id: crm.createId("addon_req"),
        createdAt: new Date().toISOString(),
        status: "neu",
        items,
        message,
      };
      const saved = await crm.upsertCustomer({ ...customer, addOnRequests: [...(customer.addOnRequests || []), request] });
      await sendAddOnRequestNotification(saved, request);
      return res.status(200).json({ customer: saved, request });
    }

    if (req.method === "POST" && action === "portal-upload-document") {
      const customer = await getPortalCustomer(req);
      const title = normalizeString(req.body?.title) || "Unterzeichneter Vertrag";
      const kind = normalizeString(req.body?.kind) || "signed_contract";
      const documentId = normalizeString(req.body?.documentId) || "doc-signed-contract";
      const fileName = normalizeString(req.body?.fileName) || `${title}.pdf`;
      const mimeType = normalizeString(req.body?.mimeType) || "application/octet-stream";
      const session = await createDriveUploadSession(customer, { title, kind, documentId, fileName, mimeType });
      return res.status(200).json(session);
    }

    if (req.method === "POST" && action === "portal-upload-document-chunk") {
      await getPortalCustomer(req);
      const result = await uploadDriveChunk({
        uploadUrl: normalizeString(req.body?.uploadUrl),
        mimeType: normalizeString(req.body?.mimeType) || "application/octet-stream",
        contentBase64: normalizeString(req.body?.contentBase64),
        start: Number(req.body?.start),
        end: Number(req.body?.end),
        total: Number(req.body?.total),
      });
      return res.status(200).json(result);
    }

    if (req.method === "POST" && action === "portal-finish-document-upload") {
      const customer = await getPortalCustomer(req);
      const fileId = normalizeString(req.body?.fileId);
      if (!fileId) return res.status(400).json({ error: "fileId is required" });
      const result = await finishDriveDocumentUpload(customer, {
        title: normalizeString(req.body?.title) || "Unterzeichneter Vertrag",
        kind: normalizeString(req.body?.kind) || "signed_contract",
        documentId: normalizeString(req.body?.documentId) || "doc-signed-contract",
        fileName: normalizeString(req.body?.fileName) || "Unterzeichneter Vertrag.pdf",
        mimeType: normalizeString(req.body?.mimeType) || "application/octet-stream",
        fileId,
      });
      if (process.env.SMTP_USER) {
        const body = [
          "Servus Mario,",
          "",
          `${customer.name || "Ein Kunde"} hat im Kundenportal einen unterzeichneten Vertrag hochgeladen.`,
          "",
          `Datei: ${result.document.fileName || result.document.title}`,
          `Link: ${result.document.url}`,
        ].join("\n");
        await createTransport().sendMail({
          from: `"Mario Website" <${process.env.SMTP_USER}>`,
          to: process.env.MARIO_NOTIFICATION_EMAIL || process.env.SMTP_USER,
          subject: `Unterzeichneter Vertrag hochgeladen: ${customer.name || "Kunde"}`,
          html: mailHtml(body),
          text: body,
        });
      }
      return res.status(200).json(result);
    }

    if (req.method === "GET" && action === "public-offer") {
      const token = normalizeString(req.query.token);
      if (!token) return res.status(400).json({ error: "token is required" });
      const offer = await crm.getOfferByToken(token);
      if (!offer || offer.status === "entwurf") return res.status(404).json({ error: "Angebot nicht gefunden" });
      return res.status(200).json({ offer });
    }

    if (req.method === "GET" && action === "download-offer") {
      const token = normalizeString(req.query.token);
      if (!token) return res.status(400).json({ error: "token is required" });
      const offer = await crm.getOfferByToken(token);
      if (!offer || offer.status === "entwurf") return res.status(404).json({ error: "Angebot nicht gefunden" });
      const prepared = await prepareOfferForPdf(offer);
      const pdfBuffer = renderOfferPdf(prepared);
      const fileName = `${prepared.customerName || "Angebot"} - Angebot.pdf`.replace(/[^a-z0-9 ._-]+/gi, "-");
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
      return res.status(200).send(pdfBuffer);
    }

    if (req.method === "POST" && action === "offer-response") {
      const token = normalizeString(req.body?.token);
      const status = normalizeString(req.body?.status) as CrmOffer["status"];
      const responseMessage = normalizeString(req.body?.responseMessage);
      if (!["angenommen", "abgelehnt", "aenderungswunsch"].includes(status)) return res.status(400).json({ error: "Ungültiger Status" });
      const offer = await crm.getOfferByToken(token);
      if (!offer || offer.status === "entwurf") return res.status(404).json({ error: "Angebot nicht gefunden" });
      const saved = await crm.upsertOffer({ ...offer, status, responseMessage, respondedAt: new Date().toISOString() });
      await sendOfferNotification(saved);
      return res.status(200).json({ offer: saved });
    }

    if (!ensureAdmin(req, res)) return;

    if (action.startsWith('kpi-')) {
      const { default: kpiHandler } = await import('../src/server/kpi.js');
      return await kpiHandler({ method: req.method, headers: req.headers, query: { ...req.query, action: action.slice(4) }, body: req.body }, res);
    }

    if (req.method === "GET" && action === "bootstrap") {
      const [inquiries, customers, serviceCatalog, offers] = await Promise.all([crm.listInquiries(), crm.listCustomers(), crm.getServiceCatalog(), crm.listOffers()]);
      return res.status(200).json({ inquiries, customers, offers, workflow: crm.WORKFLOW, mailTemplates: crm.MAIL_TEMPLATES, serviceCatalog });
    }

    if (req.method === "POST" && action === "create-offer") {
      const sourceType = normalizeString(req.body?.sourceType) === "inquiry" ? "inquiry" : "customer";
      const sourceId = normalizeString(req.body?.sourceId);
      if (!sourceId) return res.status(400).json({ error: "sourceId is required" });
      const sourceOverride = req.body?.sourceOverride && req.body.sourceOverride.id === sourceId ? req.body.sourceOverride : null;
      const source = sourceOverride || (sourceType === "customer" ? await crm.getCustomer(sourceId) : (await crm.listInquiries()).find((item) => item.id === sourceId));
      if (!source) return res.status(404).json({ error: "Quelle nicht gefunden" });
      const catalog = await crm.getServiceCatalog();
      const base = offerFromSource(source as any, sourceType, catalog);
      const offer = await crm.upsertOffer({ ...base, total: String(calculateOfferTotal(base)) });
      return res.status(201).json({ offer });
    }

    if (req.method === "PUT" && action === "offer") {
      const input = req.body?.offer as Partial<CrmOffer>;
      if (!input?.id) return res.status(400).json({ error: "offer.id is required" });
      const existing = await crm.getOffer(input.id);
      if (!existing) return res.status(404).json({ error: "Offer not found" });
      const merged = { ...existing, ...input, items: normalizeOfferItems(input.items ?? existing.items) };
      const saved = await crm.upsertOffer({ ...merged, total: String(calculateOfferTotal(merged)) });
      return res.status(200).json({ offer: saved });
    }

    if (req.method === "POST" && action === "preview-offer") {
      const input = req.body?.offer as Partial<CrmOffer>;
      if (!input?.id) return res.status(400).json({ error: "offer.id is required" });
      const existing = await crm.getOffer(input.id);
      if (!existing) return res.status(404).json({ error: "Offer not found" });
      const saved = await prepareOfferForPdf(existing, input);
      const pdfBuffer = renderOfferPdf(saved);
      const fileName = `${saved.customerName || "Angebot"} - Angebot.pdf`.replace(/[^a-z0-9 ._-]+/gi, "-");
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
      res.setHeader("X-Mario-Offer-Items", String(normalizeOfferItems(saved.items || []).length));
      return res.status(200).send(pdfBuffer);
    }

    if (req.method === "POST" && action === "send-offer") {
      const offerId = normalizeString(req.body?.offerId);
      const subject = normalizeString(req.body?.subject) || "Euer persönliches Angebot";
      const body = normalizeString(req.body?.body) || "Servus ihr Lieben,\n\nich habe euch euer persönliches Angebot vorbereitet. Ihr könnt es euch über den Link in Ruhe ansehen und direkt annehmen, ablehnen oder Änderungswünsche schicken.\n\n{offerUrl}\n\nIch freue mich von euch zu hören.";
      const offer = await crm.getOffer(offerId);
      if (!offer) return res.status(404).json({ error: "Offer not found" });
      if (!offer.email) return res.status(400).json({ error: "Angebot hat keine E-Mail-Adresse" });

      const prepared = await prepareOfferForPdf(offer);
      const pdfBuffer = renderOfferPdf(prepared);
      const offerCustomer = prepared.customerId ? await crm.getCustomer(prepared.customerId) : null;
      const folderId = offerCustomer
        ? await ensureCustomerDriveFolder(offerCustomer)
        : normalizeString(process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID);
      let uploaded = { fileId: "", url: "" };
      if (folderId) {
        try {
          if (prepared.driveFileId) await deleteDriveFile(prepared.driveFileId);
          uploaded = await uploadBufferToDrive({ folderId, fileName: `${prepared.customerName || "Angebot"} - Angebot.pdf`, mimeType: "application/pdf", buffer: pdfBuffer });
        } catch (driveError) {
          console.warn("offer pdf drive upload failed; continuing with email/link send", driveError);
        }
      } else {
        console.warn("offer pdf drive upload skipped; GOOGLE_DRIVE_ROOT_FOLDER_ID is not configured");
      }
      const publicUrl = process.env.PUBLIC_URL || "https://www.marioschub.com";
      const saved = await crm.upsertOffer({ ...prepared, status: "gesendet", sentAt: new Date().toISOString(), pdfUrl: uploaded.url, driveFileId: uploaded.fileId });

      if (saved.customerId) {
        const customer = await crm.getCustomer(saved.customerId);
        if (customer) {
          const document = { id: `doc-offer-${saved.id}`, kind: "offer", title: saved.title || "Angebot", url: uploaded.url, driveFileId: uploaded.fileId, fileName: "Angebot.pdf", mimeType: "application/pdf", uploadedAt: new Date().toISOString() };
          await crm.upsertCustomer({
            ...customer,
            offerUrl: uploaded.url || customer.offerUrl,
            documents: uploaded.url ? upsertDocument(customer, document) : customer.documents,
            status: "angebot" as CustomerStatus,
          });
        }
      }
      if (saved.inquiryId) await crm.updateInquiryStatus(saved.inquiryId, "angebot");

      const offerUrl = `${publicUrl}/angebot/${saved.publicToken}`;
      const renderedBody = body.replaceAll("{offerUrl}", offerUrl).replaceAll("{customerName}", saved.customerName || "");
      const offerCopyEmail = normalizeString(process.env.MARIO_OFFER_COPY_EMAIL);
      await createTransport().sendMail({
        from: `"Mario Schubert Photography" <${process.env.SMTP_USER}>`,
        to: saved.email,
        ...(offerCopyEmail ? { bcc: offerCopyEmail } : {}),
        subject,
        html: marioMailHtml(renderedBody),
        text: renderedBody,
        attachments: [{ filename: "Angebot.pdf", content: pdfBuffer, contentType: "application/pdf" }],
      });
      return res.status(200).json({ offer: saved, offerUrl, recipient: saved.email, copyRecipient: offerCopyEmail });
    }

    if (req.method === "POST" && action === "delete-offer") {
      const offerId = normalizeString(req.body?.offerId);
      const offer = await crm.getOffer(offerId);
      if (!offer) return res.status(404).json({ error: "Offer not found" });
      if (offer.driveFileId) await deleteDriveFile(offer.driveFileId);
      await crm.deleteOffer(offer.id);
      return res.status(200).json({ success: true });
    }

    if (req.method === "PUT" && action === "service-catalog") {
      const serviceCatalog = await crm.saveServiceCatalog(req.body?.serviceCatalog || []);
      return res.status(200).json({ serviceCatalog });
    }

    if (req.method === "POST" && action === "resolve-add-on-request") {
      const customerId = normalizeString(req.body?.customerId);
      const requestId = normalizeString(req.body?.requestId);
      const status = normalizeString(req.body?.status) || "akzeptiert";
      const customer = await crm.getCustomer(customerId);
      if (!customer) return res.status(404).json({ error: "Customer not found" });
      const requests = customer.addOnRequests || [];
      const request = requests.find((item: AddOnRequest) => item.id === requestId);
      if (!request) return res.status(404).json({ error: "Add-on request not found" });
      const items = normalizeRequestedServices(req.body?.items).map((item: ServiceItem) => ({ ...item, id: item.id.startsWith("addon_item") ? item.id : crm.createId("service") }));
      const updatedRequests = requests.map((item: AddOnRequest) => (item.id === requestId ? { ...item, status, items: items.length ? items : item.items } : item));
      const saved = await crm.upsertCustomer({
        ...customer,
        addOnRequests: updatedRequests,
        customServices: status === "akzeptiert" ? [...(customer.customServices || []), ...(items.length ? items : request.items)] : customer.customServices || [],
      });
      return res.status(200).json({ customer: saved });
    }

    if (req.method === "POST" && action === "customer") {
      const customer = await crm.appendCustomer(req.body?.customer || {});
      return res.status(201).json({ customer });
    }

    if (req.method === "PUT" && action === "customer") {
      const customer = req.body?.customer as CrmCustomer | undefined;
      if (!customer?.id) return res.status(400).json({ error: "customer.id is required" });
      const saved = await crm.upsertCustomer(customer);
      return res.status(200).json({ customer: saved });
    }

    if (req.method === "POST" && action === "convert-inquiry") {
      const inquiryId = normalizeString(req.body?.inquiryId);
      const inquiries = await crm.listInquiries();
      const inquiry = inquiries.find((item) => item.id === inquiryId);
      if (!inquiry) return res.status(404).json({ error: "Inquiry not found" });
      const customer = await crm.appendCustomer({
        sourceInquiryId: inquiry.id,
        status: "anfrage",
        name: inquiry.name,
        brideName: inquiry.brideName,
        groomName: inquiry.groomName,
        email: inquiry.email,
        phone: inquiry.phone,
        category: inquiry.category,
        eventDate: inquiry.eventDate,
        customerAddress: inquiry.customerAddress,
        locationAddress: inquiry.locationAddress,
        locations: inquiry.locations,
        bookedServices: inquiry.selectedPackages,
        notes: inquiry.message,
      });
      await crm.updateInquiryStatus(inquiry.id, "umgewandelt", customer.id);
      return res.status(201).json({ customer });
    }

    if (req.method === "PUT" && action === "inquiry-status") {
      const id = normalizeString(req.body?.id);
      const status = normalizeString(req.body?.status) as InquiryStatus;
      const inquiry = await crm.updateInquiryStatus(id, status);
      if (!inquiry) return res.status(404).json({ error: "Inquiry not found" });
      return res.status(200).json({ inquiry });
    }

    if (req.method === "POST" && action === "delete-inquiry") {
      const id = normalizeString(req.body?.id);
      if (!id) return res.status(400).json({ error: "id is required" });
      await crm.deleteInquiry(id);
      return res.status(200).json({ success: true });
    }

    if (req.method === "POST" && action === "delete-customer") {
      const id = normalizeString(req.body?.id);
      if (!id) return res.status(400).json({ error: "id is required" });
      await crm.deleteCustomer(id);
      return res.status(200).json({ success: true });
    }

    if (req.method === "POST" && action === "upload-document") {
      const customerId = normalizeString(req.body?.customerId);
      const title = normalizeString(req.body?.title) || "Dokument";
      const kind = normalizeString(req.body?.kind) || "custom";
      const documentId = normalizeString(req.body?.documentId) || (kind === "custom" ? crm.createId("doc") : `doc-${kind}`);
      const fileName = normalizeString(req.body?.fileName) || `${title}.pdf`;
      const mimeType = normalizeString(req.body?.mimeType) || "application/octet-stream";
      if (!customerId) return res.status(400).json({ error: "customerId is required" });
      const customer = await crm.getCustomer(customerId);
      if (!customer) return res.status(404).json({ error: "Customer not found" });

      const folderId = await ensureCustomerDriveFolder(customer);
      const accessToken = await driveAccessToken();
      const uploadResponse = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,webViewLink", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Type": mimeType,
        },
        body: JSON.stringify({ name: fileName, parents: [folderId] }),
      });
      if (!uploadResponse.ok) {
        const detail = await uploadResponse.text();
        throw new Error(`Google Drive upload session failed: ${detail || uploadResponse.statusText}`);
      }
      const uploadUrl = uploadResponse.headers.get("location");
      if (!uploadUrl) throw new Error("Google Drive upload session did not return an upload URL");
      return res.status(200).json({ uploadUrl, document: { id: documentId, kind, title, fileName, mimeType }, folderId });
    }

    if (req.method === "POST" && action === "upload-document-chunk") {
      const uploadUrl = normalizeString(req.body?.uploadUrl);
      const mimeType = normalizeString(req.body?.mimeType) || "application/octet-stream";
      const contentBase64 = normalizeString(req.body?.contentBase64);
      const start = Number(req.body?.start);
      const end = Number(req.body?.end);
      const total = Number(req.body?.total);
      if (!uploadUrl.startsWith("https://www.googleapis.com/upload/drive/v3/files")) return res.status(400).json({ error: "Invalid Google Drive upload URL" });
      if (!contentBase64 || !Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(total)) {
        return res.status(400).json({ error: "chunk upload payload is incomplete" });
      }

      const buffer = Buffer.from(contentBase64, "base64");
      const uploadResponse = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": mimeType,
          "Content-Length": String(buffer.length),
          "Content-Range": `bytes ${start}-${end - 1}/${total}`,
        },
        body: buffer,
      });
      if (uploadResponse.status === 308) return res.status(200).json({ done: false });
      const data = await uploadResponse.json().catch(async () => ({ error: { message: await uploadResponse.text().catch(() => "") } }));
      if (!uploadResponse.ok) throw new Error(data?.error?.message || "Google Drive chunk upload failed");
      return res.status(200).json({ done: true, fileId: data.id });
    }

    if (req.method === "POST" && action === "finish-document-upload") {
      const customerId = normalizeString(req.body?.customerId);
      const title = normalizeString(req.body?.title) || "Dokument";
      const kind = normalizeString(req.body?.kind) || "custom";
      const documentId = normalizeString(req.body?.documentId) || (kind === "custom" ? crm.createId("doc") : `doc-${kind}`);
      const fileName = normalizeString(req.body?.fileName) || `${title}.pdf`;
      const mimeType = normalizeString(req.body?.mimeType) || "application/octet-stream";
      const fileId = normalizeString(req.body?.fileId);
      if (!customerId || !fileId) return res.status(400).json({ error: "customerId and fileId are required" });
      const customer = await crm.getCustomer(customerId);
      if (!customer) return res.status(404).json({ error: "Customer not found" });

      const existingDoc = (customer.documents || []).find((item: CustomerDocument) => item.id === documentId);
      if (existingDoc?.driveFileId && existingDoc.driveFileId !== fileId) await deleteDriveFile(existingDoc.driveFileId);
      const folderId = customer.driveFolderId || (await ensureCustomerDriveFolder(customer));
      const drive = driveClient();
      await drive.permissions.create({ fileId, supportsAllDrives: true, requestBody: { type: "anyone", role: "reader" } });
      const file = await drive.files.get({ fileId, supportsAllDrives: true, fields: "webViewLink" });
      const url = file.data.webViewLink || "";
      const document = { id: documentId, kind, title, url, driveFileId: fileId, fileName, mimeType, uploadedAt: new Date().toISOString() };
      const saved = await crm.upsertCustomer({
        ...customer,
        driveFolderId: folderId,
        documents: upsertDocument(customer, document),
        offerUrl: kind === "offer" ? url : customer.offerUrl,
        contractUrl: kind === "contract" ? url : customer.contractUrl,
        invoiceUrl: kind === "invoice" ? url : customer.invoiceUrl,
      });
      return res.status(200).json({ customer: saved, document });
    }

    if (req.method === "POST" && action === "delete-document") {
      const customerId = normalizeString(req.body?.customerId);
      const documentId = normalizeString(req.body?.documentId);
      if (!customerId || !documentId) return res.status(400).json({ error: "customerId and documentId are required" });
      const customer = await crm.getCustomer(customerId);
      if (!customer) return res.status(404).json({ error: "Customer not found" });
      const document = (customer.documents || []).find((item: CustomerDocument) => item.id === documentId);
      if (document?.driveFileId) await deleteDriveFile(document.driveFileId);
      const kind = document?.kind || documentId.replace("doc-", "");
      const saved = await crm.upsertCustomer({
        ...customer,
        documents: (customer.documents || []).filter((item: CustomerDocument) => item.id !== documentId),
        offerUrl: kind === "offer" ? "" : customer.offerUrl,
        contractUrl: kind === "contract" ? "" : customer.contractUrl,
        invoiceUrl: kind === "invoice" ? "" : customer.invoiceUrl,
      });
      return res.status(200).json({ customer: saved });
    }

    if (req.method === "POST" && action === "send-inquiry-mail") {
      const inquiryId = normalizeString(req.body?.inquiryId);
      const templateKey = normalizeString(req.body?.templateKey);
      const subject = normalizeString(req.body?.subject);
      const body = normalizeString(req.body?.body);
      const attachmentUrl = normalizeString(req.body?.attachmentUrl);
      const attachmentName = normalizeString(req.body?.attachmentName) || "Anhang";
      const inquiry = (await crm.listInquiries()).find((item) => item.id === inquiryId);
      if (!inquiry) return res.status(404).json({ error: "Inquiry not found" });
      if (!inquiry.email) return res.status(400).json({ error: "Inquiry has no email" });
      if (!subject || !body) return res.status(400).json({ error: "subject and body are required" });

      const renderedSubject = renderInquiryTemplate(subject, inquiry);
      const renderedBody = ensureMarioSignature(renderInquiryTemplate(body, inquiry));

      await createTransport().sendMail({
        from: `"Mario Schubert Photography" <${process.env.SMTP_USER}>`,
        to: inquiry.email,
        bcc: process.env.SMTP_USER,
        subject: renderedSubject,
        html: marioMailHtml(renderedBody),
        text: renderedBody,
        attachments: attachmentUrl ? [{ filename: attachmentName, path: attachmentUrl }] : undefined,
      });

      await crm.appendMailLog({
        id: crm.createId("mail"),
        customerId: inquiry.id,
        templateKey,
        to: inquiry.email,
        subject: renderedSubject,
        body: renderedBody,
        sentAt: new Date().toISOString(),
      });

      return res.status(200).json({ success: true });
    }

    if (req.method === "POST" && action === "send-mail") {
      const customerId = normalizeString(req.body?.customerId);
      const templateKey = normalizeString(req.body?.templateKey);
      const subject = normalizeString(req.body?.subject);
      const body = normalizeString(req.body?.body);
      const attachmentUrl = normalizeString(req.body?.attachmentUrl);
      const attachmentName = normalizeString(req.body?.attachmentName) || "Anhang";
      const customer = await crm.getCustomer(customerId);
      if (!customer) return res.status(404).json({ error: "Customer not found" });
      const recipients = customerMailRecipients(customer);
      if (recipients.length === 0) return res.status(400).json({ error: "Customer has no email" });
      if (!subject || !body) return res.status(400).json({ error: "subject and body are required" });

      const renderedSubject = crm.applyTemplate(subject, customer);
      const renderedBody = ensureMarioSignature(crm.applyTemplate(body, customer));

      await createTransport().sendMail({
        from: `"Mario Schubert Photography" <${process.env.SMTP_USER}>`,
        to: recipients,
        bcc: process.env.SMTP_USER,
        subject: renderedSubject,
        html: marioMailHtml(renderedBody),
        text: renderedBody,
        attachments: attachmentUrl ? [{ filename: attachmentName, path: attachmentUrl }] : undefined,
      });

      await crm.appendMailLog({
        id: crm.createId("mail"),
        customerId: customer.id,
        templateKey,
        to: recipients.join(", "),
        subject: renderedSubject,
        body: renderedBody,
        sentAt: new Date().toISOString(),
      });

      const updates: Partial<CrmCustomer> = {};
      if (templateKey === "contract") {
        updates.contractStatus = "gesendet";
        updates.status = "vertrag" as CustomerStatus;
      }
      if (templateKey === "gallery") updates.status = "galerie" as CustomerStatus;
      if (Object.keys(updates).length > 0) {
        await crm.upsertCustomer({ ...customer, ...updates });
      }

      return res.status(200).json({ success: true });
    }

    if (req.method === "POST" && action === "provision-portal") {
      const customerId = normalizeString(req.body?.customerId);
      const customer = await crm.getCustomer(customerId);
      if (!customer) return res.status(404).json({ error: "Customer not found" });
      const recipients = customerMailRecipients(customer);
      if (recipients.length === 0) return res.status(400).json({ error: "Customer has no email" });
      const portalPassword = crm.createPortalPassword(customer.eventDate);
      if (!portalPassword) return res.status(400).json({ error: "Customer eventDate is required for portal password" });
      const preparedCustomer = await crm.upsertCustomer({
        ...customer,
        portalEnabled: true,
        portalPassword,
        portalPublishedAt: new Date().toISOString(),
      });
      const template = crm.MAIL_TEMPLATES.portal;
      const renderedSubject = crm.applyTemplate(normalizeString(req.body?.subject) || template.subject, preparedCustomer);
      const renderedBody = ensureMarioSignature(crm.applyTemplate(normalizeString(req.body?.body) || template.body, preparedCustomer));

      await createTransport().sendMail({
        from: `"Mario Schubert Photography" <${process.env.SMTP_USER}>`,
        to: recipients,
        bcc: process.env.SMTP_USER,
        subject: renderedSubject,
        html: marioMailHtml(renderedBody),
        text: renderedBody,
      });

      await crm.appendMailLog({
        id: crm.createId("mail"),
        customerId: preparedCustomer.id,
        templateKey: "portal",
        to: recipients.join(", "),
        subject: renderedSubject,
        body: renderedBody,
        sentAt: new Date().toISOString(),
      });

      return res.status(200).json({ customer: preparedCustomer, portalPassword });
    }

    return res.status(404).json({ error: "Unknown CRM action" });
  } catch (error: any) {
    console.error("mario-crm error", error);
    const detail = error?.response?.data?.error_description || error?.response?.data?.error?.message || error?.errors?.[0]?.message || error?.message;
    return res.status(500).json({ error: detail || "Internal server error" });
  }
}
