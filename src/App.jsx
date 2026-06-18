import { useState, useEffect, useCallback, useReducer, useRef } from "react";

// ==================== STORAGE & API ====================
const SHEET_API = "https://script.google.com/macros/s/AKfycbzRcH7zWxI-OwSpPC-TogaSvPdmWN9pas3JxiTUp6ZOCDf5XhPF4D1JNRuxWALSckbh/exec"; 

async function saveToSheet(bill) {
  try {
    await fetch(SHEET_API, {
      method: "POST",
      mode: "no-cors",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(bill)
    });
  } catch (err) {
    console.error("ส่ง Google Sheets ไม่สำเร็จ", err);
  }
}

// ==================== CONSTANTS ====================
const GRADES = [
  { id: "at", label: "A ตูม", defaultPrice: 12 },
  { id: "ab", label: "A บาน", defaultPrice: 10 },
  { id: "bt", label: "B ตูม", defaultPrice: 8 },
  { id: "bb", label: "B บาน", defaultPrice: 6 },
  { id: "ct", label: "C ตูม", defaultPrice: 4 },
  { id: "cb", label: "C บาน", defaultPrice: 2 },
  { id: "tk", label: "ตกเกรด", defaultPrice: 1 },
];
const DEFAULT_PRICES = Object.fromEntries(GRADES.map(g => [g.id, g.defaultPrice]));
const KUD_RATE = 5;
const MONTHS_TH = ["","ม.ค.","ก.พ.","มี.ค.","เม.ย.","พ.ค.","มิ.ย.","ก.ค.","ส.ค.","ก.ย.","ต.ค.","พ.ย.","ธ.ค."];

function fmtThDate(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${parseInt(d)} ${MONTHS_TH[parseInt(m)]} ${parseInt(y) + 543}`;
}
function todayISO() { return new Date().toISOString().split("T")[0]; }
function fmtMoney(n) { return Math.round(n).toLocaleString("th-TH"); }
function fmtKg(n) { return parseFloat(n).toFixed(1); }

function getMondayISO(dateStr) {
  const d = new Date(dateStr);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1); 
  const monday = new Date(d.setDate(diff));
  return monday.toISOString().split("T")[0];
}

function addDays(dateStr, days) {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

function calcBill(weights, prices) {
  let totalKg = 0, totalAmt = 0;
  const rows = GRADES.map(g => {
    const kg = parseFloat(weights[g.id]) || 0;
    const price = parseFloat(prices[g.id]) || 0;
    const amt = kg * price;
    totalKg += kg;
    totalAmt += amt;
    return { ...g, kg, price, amt };
  });
  return { rows, totalKg, totalAmt };
}

// ==================== BILL PRINT MODAL ====================
function BillModal({ bill, prices, onClose, isBoss = false, ownerName = "" }) {
  const { rows, totalKg, totalAmt } = calcBill(bill?.weights || {}, prices);
  const kudAmt = totalKg * KUD_RATE;
  const grandTotal = totalAmt + kudAmt;

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ background: "#fff", borderRadius: 12, width: "100%", maxWidth: 480, maxHeight: "90vh", overflow: "auto" }}>
        
        <div style={{ padding: "14px 16px", borderBottom: "1px solid #eee", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontWeight: 600, fontSize: 15 }}>{isBoss ? "บิลเถ้าแก่" : "ใบรับซื้อ"}</span>
          <div style={{ display: "flex", gap: 8 }}>
            <button 
              onClick={() => {
                const printContents = document.getElementById("main-bill-table-area").innerHTML;
                const printWindow = window.open("", "_blank");
                printWindow.document.write(`
                  <html>
                    <head>
                      <title>${isBoss ? "บิลเถ้าแก่" : "ใบรับซื้อ"}</title>
                      <style>
                        body { font-family: 'Sarabun', sans-serif; padding: 20px; background: #fff; color: #000; }
                        .bill-tbl { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 10px; }
                        .bill-tbl th, .bill-tbl td { border: 1px solid #333; padding: 6px 8px; color: #000; }
                        .bill-tbl th { background: #f5f5f5; text-align: center; font-weight: 600; }
                        .r { text-align: right; }
                        .c { text-align: center; }
                        .tr-zero { color: #999; }
                        .tr-total { background: #eee; font-weight: 600; }
                        .tr-deduct { background: #fef3c7; color: #92400e; }
                        .tr-grand { background: #d1fae5; color: #065f46; font-weight: 600; }
                        .title-text { text-align: center; font-weight: bold; font-size: 16px; margin-bottom: 2px; }
                        .sub-text { text-align: center; font-size: 12px; color: #444; margin-bottom: 12px; }
                        .info-flex { display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 10px; border-bottom: 1px solid #ccc; padding-bottom: 6px; }
                        .signature-flex { margin-top: 30px; display: flex; justify-content: space-between; font-size: 12px; }
                      </style>
                    </head>
                    <body>
                      <div class="title-text">จุดรับซื้อหน่อไม้ฝรั่งบ้านโคกรังน้อย</div>
                      <div class="sub-text">${isBoss ? "(ใบส่งเถ้าแก่)" : "(ใบรับซื้อ)"}</div>
                      <div class="info-flex">
                        <span>วันที่: <b>${fmtThDate(bill?.date || todayISO())}</b></span>
                        <span>${isBoss ? "เจ้าของจุด" : "ชื่อ"}: <b>${isBoss ? (ownerName || "—") : (bill?.sellerName || "—")}</b></span>
                      </div>
                      ${printContents}
                      <script>
                        window.onload = function() { window.print(); setTimeout(function() { window.close(); }, 100); }
                      </script>
                    </body>
                  </html>
                `);
                printWindow.document.close();
              }} 
              style={{ padding: "6px 14px", background: "#15803d", color: "#fff", border: "none", borderRadius: 8, cursor: "pointer", fontSize: 13, fontWeight: 700 }}
            >
              🖨 พิมพ์
            </button>
            <button onClick={onClose} style={{ padding: "6px 14px", background: "#FF0000", border: "none", borderRadius: 8, cursor: "pointer", fontSize: 13 }}>ปิด</button>
          </div>
        </div>

        <div id="main-bill-table-area" style={{ padding: 20 }}>
          <table className="bill-tbl" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr>
                <th style={{ width: 62, border: "1px solid #999", padding: "5px 8px", background: "#f5f5f5", fontWeight: 600 }}>จำนวน<br /><span style={{ fontWeight: 400, fontSize: 10 }}>(กก.)</span></th>
                <th style={{ border: "1px solid #999", padding: "5px 8px", background: "#f5f5f5", fontWeight: 600 }}>รายการ</th>
                <th style={{ width: 58, border: "1px solid #999", padding: "5px 8px", background: "#f5f5f5", fontWeight: 600 }}>หน่วยละ</th>
                <th style={{ width: 76, border: "1px solid #999", padding: "5px 8px", background: "#f5f5f5", fontWeight: 600 }}>จำนวนเงิน</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id} className={r.kg === 0 ? "tr-zero" : ""}>
                  <td style={{ border: "1px solid #999", padding: "5px 8px", textAlign: "right" }}>{fmtKg(r.kg)}</td>
                  <td style={{ border: "1px solid #999", padding: "5px 8px" }}>{r.label}</td>
                  <td style={{ border: "1px solid #999", padding: "5px 8px", textAlign: "right" }}>{r.price.toFixed(0)}</td>
                  <td style={{ border: "1px solid #999", padding: "5px 8px", textAlign: "right" }}>{r.amt.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="tr-total">
                <td style={{ border: "1px solid #999", padding: "5px 8px", textAlign: "right" }}>{fmtKg(totalKg)}</td>
                <td colSpan={2} style={{ border: "1px solid #999", padding: "5px 8px", textAlign: "right" }}>รวม</td>
                <td style={{ border: "1px solid #999", padding: "5px 8px", textAlign: "right" }}>{totalAmt.toFixed(2)}</td>
              </tr>
              {isBoss && <>
                <tr className="tr-deduct">
                  <td style={{ border: "1px solid #999", padding: "5px 8px", textAlign: "right" }}>{fmtKg(totalKg)}</td>
                  <td colSpan={2} style={{ border: "1px solid #999", padding: "5px 8px", textAlign: "right" }}>ค่าคัด ({KUD_RATE} บ./กก.)</td>
                  <td style={{ border: "1px solid #999", padding: "5px 8px", textAlign: "right" }}>{kudAmt.toFixed(2)}</td>
                </tr>
                <tr className="tr-grand">
                  <td style={{ border: "1px solid #999", padding: "5px 8px" }}></td>
                  <td colSpan={2} style={{ border: "1px solid #999", padding: "5px 8px", textAlign: "right" }}>ยอดรวมทั้งสิ้น</td>
                  <td style={{ border: "1px solid #999", padding: "5px 8px", textAlign: "right" }}>{grandTotal.toFixed(2)}</td>
                </tr>
              </>}
            </tfoot>
          </table>
          <div style={{ marginTop: 24, display: "flex", justifycontent: "space-between", fontSize: 12, color: "#555" }}>
            <div style={{ textAlign: "center", width: 120 }}>
              <div style={{ borderBottom: "1px solid #888", height: 24, marginBottom: 4 }}></div>
              {isBoss ? "ผู้ส่ง (เจ้าของจุด)" : "ผู้รับเงิน"}
            </div>
            <div style={{ textAlign: "center", width: 120 }}>
              <div style={{ borderBottom: "1px solid #888", height: 24, marginBottom: 4 }}></div>
              {isBoss ? "ผู้รับ (เถ้าแก่)" : "เจ้าของจุด"}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

// ==================== PRICE SETTINGS MODAL ====================
function PriceModal({ prices, onChange, onClose }) {
  const [local, setLocal] = useState({ ...prices });
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 999, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ background: "#fff", borderRadius: 12, width: "100%", maxWidth: 360 }}>
        <div style={{ padding: "14px 16px", borderBottom: "1px solid #eee", fontWeight: 600, fontSize: 15 }}>ตั้งราคารับซื้อ</div>
        <div style={{ padding: 16, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          {GRADES.map(g => (
            <div key={g.id} style={{ background: "#f8fafc", borderRadius: 8, padding: "8px 12px" }}>
              <div style={{ fontSize: 11, color: "#64748b", marginBottom: 3 }}>{g.label}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <input type="number" min="0" value={local[g.id]} onChange={e => setLocal(p => ({ ...p, [g.id]: e.target.value }))}
                  style={{ width: "100%", border: "1px solid #e2e8f0", borderRadius: 6, padding: "4px 8px", fontSize: 15, fontWeight: 600, textAlign: "right" }} />
                <span style={{ fontSize: 12, color: "#94a3b8", whiteSpace: "nowrap" }}>บ./กก.</span>
              </div>
            </div>
          ))}
        </div>
        <div style={{ padding: "0 16px 16px", display: "flex", gap: 8 }}>
          <button onClick={onClose} style={{ flex: 1, padding: "9px", background: "#FF0000", border: "none", borderRadius: 8, cursor: "pointer", fontSize: 14 }}>ยกเลิก</button>
          <button onClick={() => { onChange(local); onClose(); }} style={{ flex: 1, padding: "9px", background: "#15803d", color: "#fff", border: "none", borderRadius: 8, cursor: "pointer", fontSize: 14, fontWeight: 600 }}>บันทึกราคา</button>
        </div>
      </div>
    </div>
  );
}

// ==================== PAGE: รับซื้อ ====================
function PageBuy({ state, dispatch }) {
  const { prices, sellers, bills, currentDate } = state;
  const [sellerName, setSellerName] = useState("");
  const [weights, setWeights] = useState(Object.fromEntries(GRADES.map(g => [g.id, ""])));
  const [showBill, setShowBill] = useState(null);
  const [showPrices, setShowPrices] = useState(false);
  const [saved, setSaved] = useState(false);

  const { rows, totalKg, totalAmt } = calcBill(weights, prices);
  const todayBills = bills.filter(b => b.date === currentDate);

  function reset() {
    setWeights(Object.fromEntries(GRADES.map(g => [g.id, ""])));
    setSellerName("");
    setSaved(false);
  }

  async function handleSave() {
    if (!sellerName.trim()) return alert("กรุณาเลือกหรือกรอกชื่อผู้ขาย");
    if (totalKg === 0) return alert("กรุณากรอกน้ำหนักอย่างน้อย 1 เกรด");
    
    const bill = { 
      id: Date.now(), 
      date: currentDate, 
      sellerName: sellerName.trim(), 
      weights: { ...weights }, 
      prices: { ...prices }, 
      totalKg, 
      totalAmt 
    };

    await saveToSheet(bill);

    dispatch({ type: "ADD_BILL", bill });
    if (!sellers.includes(sellerName.trim())) dispatch({ type: "ADD_SELLER", name: sellerName.trim() });
    setSaved(true);
    setShowBill(bill);
  }

  const inputStyle = {
    width: "100%", border: "1.5px solid #e2e8f0", borderRadius: 10, padding: "10px 12px",
    fontSize: 20, fontWeight: 700, textAlign: "right", background: "#fff", outline: "none",
    color: "#0f172a", fontFamily: "inherit"
  };

  return (
    <div style={{ maxWidth: 480, margin: "0 auto", padding: "0 0 80px" }}>
      {showPrices && <PriceModal prices={prices} onChange={p => dispatch({ type: "SET_PRICES", prices: p })} onClose={() => setShowPrices(false)} />}
      {showBill && <BillModal bill={showBill} prices={prices} onClose={() => { setShowBill(null); reset(); }} />}

      <div style={{ padding: "16px 16px 0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div style={{ fontSize: 11, color: "#64748b" }}>{fmtThDate(currentDate)}</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: "#14532d" }}>รับซื้อรายวัน</div>
        </div>
        <button onClick={() => setShowPrices(true)} style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 8, padding: "6px 12px", fontSize: 12, cursor: "pointer", color: "#15803d" }}>
          ⚙ ตั้งราคา
        </button>
      </div>

      <div style={{ margin: "14px 16px 0" }}>
        <div style={{ fontSize: 12, color: "#64748b", marginBottom: 5 }}>ชื่อผู้ขาย</div>
        <div style={{ position: "relative" }}>
          <input list="seller-list" value={sellerName} onChange={e => setSellerName(e.target.value)}
            placeholder="เลือกหรือพิมพ์ชื่อ..."
            style={{ width: "100%", border: "1.5px solid #d1fae5", borderRadius: 10, padding: "11px 14px", fontSize: 16, fontWeight: 600, background: "#f0fdf4", outline: "none", color: "#14532d", fontFamily: "inherit" }} />
          <datalist id="seller-list">{sellers.map(s => <option key={s} value={s} />)}</datalist>
        </div>
      </div>

      <div style={{ margin: "12px 16px 0", background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, overflow: "hidden" }}>
        {GRADES.map((g, i) => (
          <div key={g.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderBottom: i < GRADES.length - 1 ? "1px solid #f1f5f9" : "none" }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600, fontSize: 15, color: "#0f172a" }}>{g.label}</div>
              <div style={{ fontSize: 11, color: "#94a3b8" }}>{prices[g.id]} บ./กก.</div>
            </div>
            <div style={{ width: 100 }}>
              <input type="number" min="0" step="0.1" placeholder="0.0" value={weights[g.id]} onChange={e => setWeights(w => ({ ...w, [g.id]: e.target.value }))} style={inputStyle} />
            </div>
            <div style={{ width: 16, fontSize: 11, color: "#94a3b8" }}>กก.</div>
          </div>
        ))}
      </div>

      <div style={{ margin: "12px 16px 0", background: "#f0fdf4", border: "1.5px solid #86efac", borderRadius: 12, padding: "14px 16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div style={{ fontSize: 12, color: "#16a34a" }}>ยอดรวม</div>
            <div style={{ fontSize: 11, color: "#86efac" }}>รวม {fmtKg(totalKg)} กก.</div>
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, color: "#14532d" }}>{fmtMoney(totalAmt)} <span style={{ fontSize: 14, fontWeight: 400 }}>บาท</span></div>
        </div>
      </div>

      {rows.filter(r => r.kg > 0).length > 0 && (
        <div style={{ margin: "8px 16px 0", fontSize: 12, color: "#64748b" }}>
          {rows.filter(r => r.kg > 0).map(r => (
            <span key={r.id} style={{ marginRight: 10 }}>{r.label} {fmtKg(r.kg)}กก. = {fmtMoney(r.amt)}บ.</span>
          ))}
        </div>
      )}

      <div style={{ margin: "14px 16px 0", display: "flex", gap: 10 }}>
        <button onClick={() => {
          if (!sellerName.trim() || totalKg === 0) return;
          const tmp = { id: "preview", date: currentDate, sellerName, weights, prices, totalKg, totalAmt };
          setShowBill(tmp);
        }}
          style={{ flex: 1, padding: "13px", background: "#fff", border: "1.5px solid #d1d5db", borderRadius: 10, cursor: "pointer", fontSize: 14, fontWeight: 600, color: "#374151" }}>
          🖨 พิมพ์บิล
        </button>
        <button onClick={handleSave} disabled={saved}
          style={{ flex: 2, padding: "13px", background: saved ? "#d1fae5" : "#15803d", border: "none", borderRadius: 10, cursor: saved ? "default" : "pointer", fontSize: 15, fontWeight: 700, color: saved ? "#14532d" : "#fff", transition: "all .2s" }}>
          {saved ? "✓ บันทึกแล้ว" : "บันทึก"}
        </button>
      </div>

      {todayBills.length > 0 && (
        <div style={{ margin: "12px 16px 0", fontSize: 12, color: "#64748b", textAlign: "center" }}>
          วันนี้บันทึกแล้ว {todayBills.length} คน • รวม {fmtMoney(todayBills.reduce((a, b) => a + b.totalAmt, 0))} บาท
        </div>
      )}
    </div>
  );
}

// ==================== PAGE: ผู้ขาย ====================
function PageQueue({ state, dispatch }) {
  const { sellers } = state;
  const [newName, setNewName] = useState("");

  function addSeller() {
    const n = newName.trim();
    if (!n) return;
    if (sellers.includes(n)) return alert("มีชื่อนี้แล้ว");
    dispatch({ type: "ADD_SELLER", name: n });
    setNewName("");
  }

  return (
    <div style={{ maxWidth: 480, margin: "0 auto", padding: "16px 16px 80px" }}>
      <div style={{ fontSize: 18, fontWeight: 700, color: "#14532d", marginBottom: 14 }}>รายชื่อผู้ขาย</div>
      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <input value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => e.key === "Enter" && addSeller()}
          placeholder="เพิ่มชื่อผู้ขาย..."
          style={{ flex: 1, border: "1.5px solid #d1fae5", borderRadius: 10, padding: "10px 14px", fontSize: 15, background: "#f0fdf4", outline: "none", fontFamily: "inherit" }} />
        <button onClick={addSeller} style={{ background: "#15803d", color: "#fff", border: "none", borderRadius: 10, padding: "10px 16px", cursor: "pointer", fontSize: 15, fontWeight: 700 }}>+</button>
      </div>

      {sellers.length === 0 ? (
        <div style={{ textAlign: "center", color: "#94a3b8", padding: 40, fontSize: 14 }}>ยังไม่มีรายชื่อ<br />เพิ่มชื่อผู้ขายด้านบน</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {sellers.map((s, i) => (
            <div key={s} style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, padding: "11px 14px", display: "flex", alignItems: "center" }}>
              <div style={{ width: 28, height: 28, borderRadius: "50%", background: "#d1fae5", color: "#15803d", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, marginRight: 12 }}>{i + 1}</div>
              <div style={{ flex: 1, fontWeight: 600, fontSize: 15 }}>{s}</div>
              <button onClick={() => dispatch({ type: "REMOVE_SELLER", name: s })} style={{ background: "none", border: "none", cursor: "pointer", color: "#94a3b8", fontSize: 18, padding: "0 4px" }}>×</button>
            </div>
          ))}
        </div>
      )}
      <div style={{ marginTop: 12, fontSize: 12, color: "#94a3b8", textAlign: "center" }}>{sellers.length} คน</div>
    </div>
  );
}

// ==================== PAGE: บิลรายวัน ====================
function PageBills({ state, dispatch }) {
  const dateInputRef = useRef(null);
  const { bills, currentDate } = state;
  const [viewDate, setViewDate] = useState(currentDate);
  const [showBill, setShowBill] = useState(null);

  const dayBills = bills.filter(b => b.date === viewDate);

  function handleRemoveBill(e, bill) {
    e.stopPropagation();

    if (
      confirm(
        `คุณต้องการลบบิลของคุณ ${bill.sellerName} ใช่หรือไม่?\n(ระบบจะลบข้อมูลออกทั้งบนหน้าเว็บและใน Google Sheets ให้พร้อมกันทันที)`
      )
    ) {
      dispatch({ type: "REMOVE_BILL", id: bill.id });

      (async () => {
        try {
          await fetch(SHEET_API, {
            method: "POST",
            headers: { "Content-Type": "text/plain" },
            body: JSON.stringify({
              action: "DELETE_BILL",
              date: bill.date,
              sellerName: bill.sellerName
            })
          });
        } catch (err) {
          console.error("เชื่อมต่อเพื่อลบใน Google Sheets ไม่สำเร็จ", err);
        }
      })();
    }
  }

  return (
    <div style={{ maxWidth: 480, margin: "0 auto", padding: "16px 16px 80px" }}>
      {showBill && (
        <BillModal
          bill={showBill}
          prices={showBill.prices}
          onClose={() => setShowBill(null)}
        />
      )}

      <div
        style={{
          fontSize: 18,
          fontWeight: 700,
          color: "#14532d",
          marginBottom: 12
        }}
      >
        บิลรายวัน
      </div>

      {/* เลือกวันแบบกดเฉพาะไอคอน */}
      <div style={{ marginBottom: 14 }}>
        <input
          ref={dateInputRef}
          type="date"
          value={viewDate}
          onChange={(e) => setViewDate(e.target.value)}
          style={{
            position: "absolute",
            opacity: 0,
            width: 0,
            height: 0
          }}
        />

        <span
          style={{
            marginRight: 10,
            fontSize: 14,
            fontWeight: 600,
            color: "#000"
          }}
        >
          {viewDate}
        </span>

        <button
          type="button"
          onClick={() => {
            if (dateInputRef.current?.showPicker) {
              dateInputRef.current.showPicker();
            }
          }}
          style={{
            border: "1px solid #cbd5e1",
            borderRadius: 10,
            padding: "8px 12px",
            background: "#fff",
            cursor: "pointer",
            fontSize: 20
          }}
        >
          📅
        </button>
      </div>

      {dayBills.length === 0 ? (
        <div
          style={{
            textAlign: "center",
            color: "#94a3b8",
            padding: 40,
            fontSize: 14
          }}
        >
          ไม่มีบิลวันนี้
        </div>
      ) : (
        <>
          {dayBills.map((b) => {
            const { totalKg, totalAmt } = calcBill(b.weights, b.prices);

            return (
              <div
                key={b.id}
                onClick={() => setShowBill(b)}
                style={{
                  background: "#fff",
                  border: "1px solid #e2e8f0",
                  borderRadius: 12,
                  padding: "13px 16px",
                  marginBottom: 8,
                  cursor: "pointer",
                  position: "relative"
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start"
                  }}
                >
                  <div style={{ paddingRight: 30, flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 16,
                        color: "#0f172a"
                      }}
                    >
                      {b.sellerName}
                    </div>

                    <div
                      style={{
                        fontSize: 12,
                        color: "#94a3b8",
                        marginTop: 2
                      }}
                    >
                      {GRADES.filter(
                        (g) => (parseFloat(b.weights[g.id]) || 0) > 0
                      )
                        .map(
                          (g) =>
                            `${g.label} ${fmtKg(b.weights[g.id])}กก.`
                        )
                        .join(" · ")}
                    </div>
                  </div>

                  <div
                    style={{
                      textAlign: "right",
                      display: "flex",
                      alignItems: "center",
                      gap: 12
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: 18,
                          fontWeight: 800,
                          color: "#15803d"
                        }}
                      >
                        {fmtMoney(totalAmt)}
                      </div>

                      <div
                        style={{
                          fontSize: 11,
                          color: "#94a3b8"
                        }}
                      >
                        {fmtKg(totalKg)} กก.
                      </div>
                    </div>

                    <button
                      onClick={(e) => handleRemoveBill(e, b)}
                      style={{
                        background: "#fee2e2",
                        border: "none",
                        borderRadius: "50%",
                        width: 26,
                        height: 26,
                        color: "#ef4444",
                        cursor: "pointer",
                        fontSize: 14,
                        fontWeight: "bold",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: 0
                      }}
                    >
                      ×
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          <div
            style={{
              background: "#f0fdf4",
              border: "1px solid #86efac",
              borderRadius: 10,
              padding: "12px 16px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center"
            }}
          >
            <div style={{ fontSize: 13, color: "#16a34a" }}>
              {dayBills.length} คน ·{" "}
              {fmtKg(
                dayBills.reduce(
                  (a, b) => a + calcBill(b.weights, b.prices).totalKg,
                  0
                )
              )}{" "}
              กก.
            </div>

            <div
              style={{
                fontSize: 18,
                fontWeight: 800,
                color: "#14532d"
              }}
            >
              {fmtMoney(
                dayBills.reduce(
                  (a, b) => a + calcBill(b.weights, b.prices).totalAmt,
                  0
                )
              )}{" "}
              บาท
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ==================== PAGE: สรุปจุด ====================
function PageSummary({ state, dispatch }) {
  const { bills, currentDate } = state;
  const [viewDate, setViewDate] = useState(currentDate);
  const [ownerName, setOwnerName] = useState(state.ownerName || "");
  const [showBossBill, setShowBossBill] = useState(false);
  const [loadingWeek, setLoadingWeek] = useState(false); 

  const dayBills = bills.filter(b => b.date === viewDate);
  const totalKg = dayBills.reduce((a, b) => a + b.totalKg, 0);
  const totalAmt = dayBills.reduce((a, b) => a + b.totalAmt, 0);
  const kudAmt = totalKg * KUD_RATE;
  const bossAmt = totalAmt + kudAmt;

  const bossBillData = {
    id: "boss", date: viewDate, sellerName: ownerName,
    weights: GRADES.reduce((acc, g) => {
      acc[g.id] = dayBills.reduce((a, b) => a + (parseFloat(b.weights[g.id]) || 0), 0);
      return acc;
    }, {}),
    prices: state.prices, totalKg, totalAmt
  };

  async function handleSendDayToWeekSheet() {
    if (dayBills.length === 0) return alert("ไม่มีข้อมูลของวันนี้ให้ส่งครับ");
    if (!confirm(`คุณต้องการส่งยอดเงินรวมของวันนี้ ของลูกค้าทั้งหมด ${dayBills.length} คน ไปบันทึกในแท็บ week ใช่หรือไม่?`)) return;

    setLoadingWeek(true);
    let successCount = 0;

    try {
      const mappingDays = { 1: "จันทร์", 2: "อังคาร", 3: "พุธ", 4: "พฤหัส", 5: "ศุกร์", 6: "เสาร์", 0: "อาทิตย์" };
      const dayName = mappingDays[new Date(viewDate).getDay()];

      if (!dayName) throw new Error("คำนวณชื่อวันไม่ถูกต้อง");

      for (const bill of dayBills) {
        const { totalAmt: billAmt } = calcBill(bill.weights, bill.prices);
        await fetch(SHEET_API, {
          method: "POST",
          headers: { "Content-Type": "text/plain" },
          body: JSON.stringify({ action: "SAVE_WEEK", sellerName: bill.sellerName, dayOfWeek: dayName, value: billAmt })
        });
        successCount++;
      }
      alert(`🚀 บันทึกยอดเงินลงช่อง [วัน${dayName}] ในชีท week สำเร็จเรียบร้อยครบทั้ง ${successCount} คนแล้วครับ!`);
    } catch (err) {
      console.error(err);
      alert("เกิดข้อผิดพลาดในการส่งข้อมูลเข้าชีท week");
    } finally {
      setLoadingWeek(false);
    }
  }

  function handleResetApp() {
    if (confirm("⚠️ คุณต้องการล้างข้อมูลบิลทั้งหมดในแอปเพื่อขึ้นรอบใหม่ใช่หรือไม่?\n(ข้อมูลใน Google Sheets จะคงอยู่ปกติ)")) {
      localStorage.removeItem("asparagus_app_state");
      window.location.reload();
    }
  }

  const statCard = (label, value, unit, color = "#14532d") => (
    <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: "14px 16px" }}>
      <div style={{ fontSize: 11, color: "#64748b", marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 800, color }}>{value} <span style={{ fontSize: 13, fontWeight: 400, color: "#94a3b8" }}>{unit}</span></div>
    </div>
  );

  return (
    <div style={{ maxWidth: 480, margin: "0 auto", padding: "16px 16px 80px" }}>
      {showBossBill && <BillModal bill={bossBillData} prices={state.prices} isBoss={true} ownerName={ownerName} onClose={() => setShowBossBill(false)} />}
      
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: "#14532d" }}>สรุปทั้งจุด</div>
        <input type="date" value={viewDate} onChange={e => setViewDate(e.target.value)} style={{ border: "1.5px solid #cbd5e1", borderRadius: 8, padding: "6px 10px", fontSize: 14, background: "#fff", color: "#000", fontWeight: 600, outline: "none", fontFamily: "inherit" }} />
      </div>

      <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 12, padding: "12px 14px", marginBottom: 14 }}>
        <div style={{ fontSize: 12, color: "#000", marginBottom: 6, fontWeight: 700 }}>ชื่อเจ้าของจุด:</div>
        <input value={ownerName} onChange={e => { setOwnerName(e.target.value); dispatch({ type: "SET_OWNER", name: e.target.value }); }} placeholder="พิมพ์ชื่อเจ้าของจุด..." style={{ width: "100%", border: "1px solid #cbd5e1", borderRadius: 8, padding: "8px 12px", fontSize: 14, background: "#fff", color: "#000", fontWeight: 600, outline: "none", fontFamily: "inherit", boxSizing: "border-box" }} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 14 }}>
        {statCard("หน่อทั้งหมด", fmtKg(totalKg), "กก.")}
        {statCard("เงินรวมลูกค้า", fmtMoney(totalAmt), "บาท")}
        {statCard("ค่าคัดจุด (5บ/กก)", fmtMoney(kudAmt), "บาท", "#92400e")}
        {statCard("ยอดส่งเเ้าแก่", fmtMoney(bossAmt), "บาท", "#0f172a")}
      </div>

      <div style={{ background: "#fefce8", border: "1px solid #fde68a", borderRadius: 12, padding: "14px 16px", marginBottom: 14, display: "flex", flexDirection: "column", gap: 8 }}>
        <button onClick={() => setShowBossBill(true)} disabled={dayBills.length === 0} style={{ width: "100%", background: dayBills.length === 0 ? "#e5e7eb" : "#d97706", color: dayBills.length === 0 ? "#9ca3af" : "#fff", border: "none", borderRadius: 8, padding: "11px", cursor: dayBills.length === 0 ? "default" : "pointer", fontSize: 14, fontWeight: 700, fontFamily: "inherit" }}>🖨 ออกบิลส่งเถ้าแก่</button>
        <button onClick={handleSendDayToWeekSheet} disabled={dayBills.length === 0 || loadingWeek} style={{ width: "100%", background: dayBills.length === 0 ? "#e5e7eb" : "#2563eb", color: dayBills.length === 0 ? "#9ca3af" : "#fff", border: "none", borderRadius: 8, padding: "11px", cursor: dayBills.length === 0 ? "default" : "pointer", fontSize: 14, fontWeight: 700, fontFamily: "inherit" }}>{loadingWeek ? "⏳ กำลังส่งข้อมูลเข้า Week..." : "🚀 บันทึกยอดวันนี้เข้าชีท Week"}</button>
      </div>

      {dayBills.length > 0 && (
        <>
          <div style={{ fontSize: 12, color: "#64748b", marginBottom: 8, fontWeight: 600 }}>รายละเอียดแต่ละคน</div>
          {dayBills.map(b => (
            <div key={b.id} style={{ background: "#fff", border: "1px solid #f1f5f9", borderRadius: 10, padding: "10px 14px", marginBottom: 6, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{b.sellerName}</div>
                <div style={{ fontSize: 11, color: "#94a3b8" }}>{fmtKg(b.totalKg)} กก.</div>
              </div>
              <div style={{ fontWeight: 700, color: "#15803d", fontSize: 16 }}>{fmtMoney(b.totalAmt)} บ.</div>
            </div>
          ))}
        </>
      )}

      <button onClick={handleResetApp} style={{ width: "100%", background: "#fee2e2", color: "#ef4444", border: "1px dashed #fca5a5", borderRadius: 8, padding: "8px", cursor: "pointer", fontSize: 12, fontWeight: 600, marginTop: 14 }}>🧹 ล้างข้อมูลบิลทั้งหมดในแอป (เริ่มรอบใหม่)</button>
    </div>
  );
}

// ==================== PAGE: สรุปรายสัปดาห์ ====================
function PageWeek({ state }) {
  const { bills } = state;
  const daysTH = ["จันทร์", "อังคาร", "พุธ", "พฤหัส", "ศุกร์", "เสาร์", "อาทิตย์"];
  
  const [selectedWeekStart, setSelectedWeekStart] = useState(() => getMondayISO(todayISO()));
  const selectedWeekEnd = addDays(selectedWeekStart, 6);

  function getThaiDayName(dateString) {
    if (!dateString) return "";
    const date = new Date(dateString);
    const dayIndex = date.getDay(); 
    const mapping = { 1: "จันทร์", 2: "อังคาร", 3: "พุธ", 4: "พฤหัส", 5: "ศุกร์", 6: "เสาร์", 0: "อาทิตย์" };
    return mapping[dayIndex] || "";
  }

  const filteredBills = bills.filter(b => b.date >= selectedWeekStart && b.date <= selectedWeekEnd);

  const weekMatrix = filteredBills.reduce((acc, bill) => {
    const name = bill.sellerName;
    const dayName = getThaiDayName(bill.date);
    if (!dayName) return acc; 

    if (!acc[name]) {
      acc[name] = { 
        name, 
        จันทร์: 0, อังคาร: 0, พุธ: 0, พฤหัส: 0, ศุกร์: 0, เสาร์: 0, อาทิตย์: 0, 
        totalAmt: 0, totalKg: 0 
      };
    }
    const { totalKg, totalAmt } = calcBill(bill.weights, bill.prices);
    acc[name][dayName] += totalAmt;
    acc[name].totalAmt += totalAmt;
    acc[name].totalKg += totalKg;
    return acc;
  }, {});

  const weekDataRows = Object.values(weekMatrix);

  let grandTotalAmt = 0;
  let grandTotalKg = 0;

  weekDataRows.forEach(row => {
    grandTotalAmt += row.totalAmt;
    grandTotalKg += row.totalKg;
  });

  const totalKudAmt = grandTotalKg * KUD_RATE;

  return (
    <div style={{ maxWidth: 650, margin: "0 auto", padding: "16px 16px 80px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: "#14532d" }}>ตารางสรุปรายสัปดาห์</div>
        
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>สัปดาห์เริ่มต้น:</span>
          <input type="date" value={selectedWeekStart} 
            onChange={e => setSelectedWeekStart(getMondayISO(e.target.value))}
            style={{ border: "1.5px solid #cbd5e1", borderRadius: 8, padding: "5px 8px", fontSize: 13, background: "#fff", color: "#000", fontWeight: 600, outline: "none" }} />
        </div>

        <button 
          onClick={() => {
            const tableHTML = document.getElementById("week-table-container-area").innerHTML;
            const printWindow = window.open("", "_blank");
            printWindow.document.write(`
              <html>
                <head>
                  <title>พิมพ์สรุปรายสัปดาห์</title>
                  <style>
                    body { font-family: 'Sarabun', sans-serif; padding: 20px; background: #fff; color: #000; }
                    .print-header { text-align: center; margin-bottom: 10px; }
                    .print-title { font-size: 16px; font-weight: bold; margin-bottom: 2px; }
                    .print-subtitle { font-size: 12px; font-weight: bold; padding-bottom: 6px; border-bottom: 2px solid #000; }
                    .week-tbl { width: 100%; border-collapse: collapse; font-size: 11px; text-align: left; margin-top: 8px; }
                    .week-tbl th, .week-tbl td { border: 1px solid #333; padding: 6px 4px; color: #000; }
                    .week-tbl th { background: #f2f2f2; font-weight: bold; }
                    .bg-kud { background: #fff9db; font-weight: bold; color: #b25e00; }
                  </style>
                </head>
                <body>
                  <div class="print-header">
                    <div class="print-title">ใบสรุปยอดเงินรายสัปดาห์แยกตามรายวัน</div>
                    <div class="print-subtitle">ประจำวันที่: ${fmtThDate(selectedWeekStart)} ถึง ${fmtThDate(selectedWeekEnd)}</div>
                  </div>
                  ${tableHTML}
                  <script>
                    window.onload = function() { window.print(); setTimeout(function() { window.close(); }, 100); }
                  </script>
                </body>
              </html>
            `);
            printWindow.document.close();
          }} 
          disabled={weekDataRows.length === 0}
          style={{ background: weekDataRows.length === 0 ? "#cbd5e1" : "#15803d", color: "#fff", border: "none", borderRadius: 8, padding: "8px 14px", fontSize: 13, fontWeight: 700, cursor: weekDataRows.length === 0 ? "default" : "pointer" }}
        >
          🖨 ปริ้นใบสรุปสัปดาห์
        </button>
      </div>

      <div style={{ fontSize: 12, color: "#64748b", marginBottom: 10, fontWeight: 600 }}>
        รอบปัจจุบัน: <span style={{ color: "#0f172a" }}>{fmtThDate(selectedWeekStart)} — {fmtThDate(selectedWeekEnd)}</span>
      </div>

      {weekDataRows.length === 0 ? (
        <div style={{ textAlign: "center", color: "#94a3b8", padding: 40, fontSize: 14, background: "#fff", borderRadius: 12, border: "1px dashed #cbd5e1" }}>
          ยังไม่มีข้อมูลบิลรับซื้อในช่วงสัปดาห์นี้
        </div>
      ) : (
        <div id="week-table-container-area" style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: 12, overflowX: "auto" }}>
          <table className="week-tbl" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "#f8fafc" }}>
                <th style={{ border: "1px solid #cbd5e1", padding: "8px 6px" }}>ชื่อ</th>
                {daysTH.map(d => <th key={d} style={{ border: "1px solid #cbd5e1", padding: "8px 6px" }}>{d}</th>)}
                <th style={{ border: "1px solid #cbd5e1", padding: "8px 6px", fontWeight: 700, color: "#1e3a8a" }}>รวม</th>
              </tr>
            </thead>
            <tbody>
              {weekDataRows.map(row => (
                <tr key={row.name}>
                  <td style={{ border: "1px solid #f1f5f9", padding: "10px 4px", fontWeight: 600 }}>{row.name}</td>
                  {daysTH.map(d => (
                    <td key={d} style={{ border: "1px solid #f1f5f9", padding: "10px 4px", color: row[d] > 0 ? "#16a34a" : "#cbd5e1" }}>{row[d] > 0 ? fmtMoney(row[d]) : "-"}</td>
                  ))}
                  <td style={{ border: "1px solid #f1f5f9", padding: "10px 4px", fontWeight: 800, color: "#1e3a8a" }}>{fmtMoney(row.totalAmt)}</td>
                </tr>
              ))}

              {/* 🎯 สรุปค่าคัดสัปดาห์: ลบเครื่องหมาย Backslash หลุดบั๊กออกแล้ว ตารางจะเด้งขึ้นมาคมชัดแน่นอนครับ */}
              <tr style={{ background: "#fff9db", fontWeight: 700, color: "#b25e00" }} className="bg-kud">
                <td style={{ border: "1px solid #cbd5e1", padding: "10px 4px" }}>ค่าคัดจุด (5บ.)</td>
                {daysTH.map(d => (
                  <td key={d} style={{ border: "1px solid #cbd5e1", padding: "10px 4px", color: "#cbd5e1" }}>-</td>
                ))}
                <td style={{ border: "1px solid #cbd5e1", padding: "10px 4px", color: "#b25e00" }}>{fmtMoney(totalKudAmt)} บ.</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ==================== REDUCER ====================
function reducer(state, action) {
  switch (action.type) {
    case "ADD_BILL": return { ...state, bills: [...state.bills, action.bill] };
    case "REMOVE_BILL": return { ...state, bills: state.bills.filter(b => b.id !== action.id) };
    case "ADD_SELLER": return { ...state, sellers: [...state.sellers, action.name] };
    case "REMOVE_SELLER": return { ...state, sellers: state.sellers.filter(s => s !== action.name) };
    case "SET_PRICES": return { ...state, prices: { ...action.prices } };
    case "SET_OWNER": return { ...state, ownerName: action.name };
    case "SET_DATE": return { ...state, currentDate: action.date };
    default: return state;
  }
}

const INIT_STATE = { currentDate: todayISO(), sellers: [], bills: [], prices: { ...DEFAULT_PRICES }, ownerName: "" };

// ==================== MAIN APP ====================
const TABS = [
  { id: "buy", label: "รับซื้อ", icon: "⚖" },
  { id: "queue", label: "ผู้ขาย", icon: "👤" },
  { id: "bills", label: "บิลวันนี้", icon: "🧾" },
  { id: "summary", label: "สรุปจุด", icon: "📊" },
  { id: "week", label: "สัปดาห์", icon: "📅" },
];

export default function App() {
  const [state, dispatchRaw] = useReducer(reducer, INIT_STATE, () => {
    const saved = localStorage.getItem("asparagus_app_state");
    return saved ? JSON.parse(saved) : INIT_STATE;
  });
   
  const [tab, setTab] = useState("buy");

  useEffect(() => {
    localStorage.setItem("asparagus_app_state", JSON.stringify(state));
  }, [state]);

  const dispatch = useCallback((action) => { dispatchRaw(action); }, []);
  const pageProps = { state, dispatch };

  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", fontFamily: "'Sarabun', sans-serif" }}>
      <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700;800&display=swap" rel="stylesheet" />

      <div style={{ background: "#14532d", color: "#fff", padding: "10px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", position: "sticky", top: 0, zIndex: 100 }}>
        <div style={{ fontWeight: 800, fontSize: 15 }}>🌿 จุดรับซื้อบ้านโคกรังน้อย</div>
        <div style={{ fontSize: 12, color: "#86efac" }}>{fmtThDate(state.currentDate)}</div>
      </div>

      <div style={{ paddingBottom: 70 }}>
        {tab === "buy" && <PageBuy {...pageProps} />}
        {tab === "queue" && <PageQueue {...pageProps} />}
        {tab === "bills" && <PageBills {...pageProps} />}
        {tab === "summary" && <PageSummary {...pageProps} />}
        {tab === "week" && <PageWeek {...pageProps} />}
      </div>

      <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: "#fff", borderTop: "1px solid #e2e8f0", display: "flex", zIndex: 100 }}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{ flex: 1, padding: "10px 4px 12px", background: "none", border: "none", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
            <span style={{ fontSize: 18 }}>{t.icon}</span>
            <span style={{ fontSize: 10, fontWeight: tab === t.id ? 700 : 400, color: tab === t.id ? "#14532d" : "#94a3b8" }}>{t.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}