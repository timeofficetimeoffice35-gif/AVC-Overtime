(function () {
  /* This tool works only on this single page */
  var ALLOWED_HOST = "hrms1.mydecibel.com";
  var ALLOWED_PATH = "/tms/avcd_calculatedovertime.aspx";
  if (location.protocol !== "https:" || location.hostname.toLowerCase() !== ALLOWED_HOST || location.pathname.toLowerCase() !== ALLOWED_PATH) {
    var t = document.createElement("div");
    t.textContent = "Not Allowed: this tool works only on the Calculated OverTime page.";
    t.style.cssText = "position:fixed;top:18px;left:50%;transform:translateX(-50%);z-index:999999;background:#FEF2F2;color:#B91C1C;border:1px solid #FCA5A5;border-radius:10px;padding:10px 16px;font:13px sans-serif;box-shadow:0 4px 14px rgba(0,0,0,0.15);";
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 3500);
    return;
  }
  var old = document.getElementById("otc_wrap");
  if (old) { old.remove(); }

  /* ---------------- helpers ---------------- */
  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  function norm(s) { return (s || "").replace(/\s+/g, " ").trim(); }
  function txt(el) { return norm(el ? (el.innerText !== undefined ? el.innerText : el.textContent) : ""); }
  function fullYear(y) { return y == null ? null : (y < 100 ? y + 2000 : y); }
  function valid(c) { return c && c.m >= 1 && c.m <= 12 && c.d >= 1 && c.d <= 31; }
  function q(v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; }

  /* Date -> list of candidates {m,d,y}. fmt: "mdy" | "dmy" | null (unknown) */
  function parseDate(str, fmt) {
    str = norm(str);
    if (!str) { return []; }
    var out = [], n = str.match(/\d+/g) || [], mm = str.match(/[A-Za-z]{3,}/);
    if (mm) {
      var mo = MONTHS[mm[0].substring(0, 3).toLowerCase()];
      var four = n.filter(function (t) { return t.length === 4; });
      var small = n.filter(function (t) { return t.length <= 2; });
      if (mo && small.length) {
        var y = four.length ? +four[0] : (small.length > 1 ? fullYear(+small[1]) : null);
        out.push({ m: mo, d: +small[0], y: y });
      }
    } else if (n.length >= 3) {
      var a = +n[0], b = +n[1], c = +n[2];
      if (n[0].length === 4) {
        out.push({ m: b, d: c, y: a });
      } else {
        var y2 = fullYear(c), f = fmt;
        if (f === "mdy" && a > 12) { f = "dmy"; }
        else if (f === "dmy" && b > 12) { f = "mdy"; }
        if (f === "mdy") { out.push({ m: a, d: b, y: y2 }); }
        else if (f === "dmy") { out.push({ m: b, d: a, y: y2 }); }
        else if (a > 12) { out.push({ m: b, d: a, y: y2 }); }
        else if (b > 12) { out.push({ m: a, d: b, y: y2 }); }
        else { out.push({ m: a, d: b, y: y2 }); out.push({ m: b, d: a, y: y2 }); }
      }
    }
    return out.filter(valid);
  }

  /* CSV date is always read as mm/dd/yyyy (dd/mm only if first number > 12) */
  function datesMatch(csvStr, pageStr, pageFmt) {
    var A = parseDate(csvStr, "mdy"), B = parseDate(pageStr, pageFmt);
    for (var i = 0; i < A.length; i++) {
      for (var j = 0; j < B.length; j++) {
        if (A[i].m === B[j].m && A[i].d === B[j].d && (A[i].y == null || B[j].y == null || A[i].y === B[j].y)) { return true; }
      }
    }
    return false;
  }

  /* Detect the date format used by the page (dd/mm or mm/dd) */
  function detectPageFmt() {
    var els = document.querySelectorAll('[id="lnk_btnAtDate"]'), dm = 0, md = 0;
    for (var i = 0; i < els.length; i++) {
      var s = txt(els[i]);
      if (/[A-Za-z]{3,}/.test(s)) { continue; }
      var n = s.match(/\d+/g) || [];
      if (n.length < 3 || n[0].length === 4) { continue; }
      if (+n[0] > 12) { dm++; } else if (+n[1] > 12) { md++; }
    }
    return dm && !md ? "dmy" : (md && !dm ? "mdy" : null);
  }

  function parseCSVLine(line) {
    var res = [], cur = "", inQ = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; } else { inQ = !inQ; }
      } else if (ch === "," && !inQ) { res.push(cur); cur = ""; }
      else { cur += ch; }
    }
    res.push(cur);
    return res;
  }

  /* ---------------- UI ---------------- */
  var wrap = document.createElement("div");
  wrap.id = "otc_wrap";
  wrap.style.cssText = "position:fixed;top:18px;left:50%;transform:translateX(-50%);z-index:999999;";
  wrap.innerHTML =
    '<div style="background:#fff;border-radius:16px;width:400px;overflow:hidden;font-family:sans-serif;border:1px solid #e0edf7;box-shadow:0 8px 32px rgba(0,0,0,0.18);">' +
    '<div style="background:#0EA5E9;padding:16px 18px 14px;text-align:center;">' +
    '<p style="margin:0;font-size:17px;font-weight:600;color:#fff;">Calculated OverTime Checker</p>' +
    '<p style="margin:3px 0 0;font-size:11px;color:#BAE6FD;">Upload CSV to auto-fill overtime rows</p></div>' +
    '<div style="padding:16px 18px 14px;">' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;">' +
    '<button id="otc_dl" style="padding:9px 10px;border-radius:9px;border:none;background:#E0F2FE;font-size:12px;cursor:pointer;color:#0369A1;font-weight:500;">Download Template</button>' +
    '<button id="otc_ex" style="padding:9px 10px;border-radius:9px;border:none;background:#DCFCE7;font-size:12px;cursor:pointer;color:#166534;font-weight:500;">Export to Excel</button></div>' +
    '<label for="otc_file" style="display:flex;align-items:center;gap:10px;border:1.5px dashed #7DD3FC;border-radius:9px;padding:11px 13px;margin-bottom:12px;background:#F0F9FF;cursor:pointer;">' +
    '<div><p id="otc_fn" style="margin:0;font-size:12px;font-weight:500;color:#0369A1;">Choose a CSV file</p>' +
    '<p style="margin:0;font-size:11px;color:#94A3B8;">Columns: Emp ID, At Date (mm/dd/yyyy), Reason Type, Remarks</p></div>' +
    '<input type="file" id="otc_file" accept=".csv" style="display:none;">' +
    '<span style="margin-left:auto;padding:5px 11px;border-radius:7px;border:1px solid #7DD3FC;background:#fff;font-size:11px;color:#0284C7;font-weight:500;">Browse</span></label>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:7px;margin-bottom:12px;">' +
    '<div style="background:#F0F9FF;border-radius:9px;padding:9px 11px;font-size:12px;">Total: <b id="otc_total">0</b></div>' +
    '<div style="background:#DCFCE7;border-radius:9px;padding:9px 11px;font-size:12px;">Updated: <b id="otc_done">0</b></div>' +
    '<div style="background:#FEF2F2;border-radius:9px;padding:9px 11px;font-size:12px;">Rejected: <b id="otc_rej">0</b></div></div>' +
    '<div style="margin-bottom:10px;font-size:12px;">' +
    '<div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>Progress</span><span id="otc_pct">0%</span></div>' +
    '<div style="background:#E0F2FE;border-radius:99px;height:7px;"><div id="otc_bar" style="background:#0EA5E9;height:7px;border-radius:99px;width:0%;transition:width 0.2s;"></div></div>' +
    '<p id="otc_msg" style="margin:5px 0 0;font-size:11px;color:#64748B;">Waiting for file...</p></div>' +
    '<div id="otc_list" style="display:none;max-height:150px;overflow:auto;border:1px solid #E0F2FE;border-radius:9px;padding:6px 9px;margin-bottom:10px;font-size:11px;line-height:1.6;"></div>' +
    '<div style="display:flex;justify-content:space-between;padding-top:11px;border-top:1px solid #E0F2FE;">' +
    '<button id="otc_rep" disabled style="padding:6px 13px;border-radius:9px;border:1.5px solid #7DD3FC;background:transparent;font-size:12px;cursor:pointer;color:#0284C7;font-weight:500;opacity:0.5;">Download Progress Report</button>' +
    '<button id="otc_close" style="padding:6px 15px;border-radius:9px;border:1.5px solid #FCA5A5;background:transparent;font-size:12px;cursor:pointer;color:#DC2626;font-weight:500;">Close</button></div>' +
    '</div></div>';
  document.body.appendChild(wrap);

  function $(id) { return document.getElementById(id); }
  var results = [];

  $("otc_close").onclick = function () { wrap.remove(); };

  $("otc_dl").onclick = function () {
    var a = document.createElement("a");
    a.href = "data:text/csv," + encodeURIComponent("Emp ID,At Date,Reason Type,Remarks\n");
    a.download = "OverTime_Template.csv";
    a.click();
  };

  $("otc_ex").onclick = function () {
    var t = document.querySelector("table");
    if (!t) { alert("Table not found"); return; }
    var csv = [].slice.call(t.rows).map(function (r) {
      return [].slice.call(r.cells).map(function (d) { return '"' + txt(d).replace(/"/g, '""') + '"'; }).join("\t");
    }).join("\n");
    var a = document.createElement("a");
    a.href = "data:application/vnd.ms-excel," + encodeURIComponent(csv);
    a.download = "Export.xls";
    a.click();
  };

  function downloadReport() {
    var lines = [["Sr", "Emp ID", "At Date", "Reason Type", "Remarks", "Status", "Detail"].map(q).join(",")];
    results.forEach(function (r, i) {
      lines.push([i + 1, r.empid, r.atdate, r.reason, r.remarks, r.status, r.detail].map(q).join(","));
    });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    a.download = "OverTime_Progress_Report.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  $("otc_rep").onclick = downloadReport;

  function addLine(r) {
    var list = $("otc_list");
    list.style.display = "block";
    var d = document.createElement("div");
    var ok = r.status === "Updated";
    d.style.color = ok ? "#166534" : "#B91C1C";
    d.textContent = (ok ? "\u2714 " : "\u2718 ") + r.empid + (r.atdate ? " | " + r.atdate : "") + " - " + r.status + (r.detail ? " (" + r.detail + ")" : "");
    list.appendChild(d);
    list.scrollTop = list.scrollHeight;
  }

  /* ---------------- main ---------------- */
  $("otc_file").onchange = function (e) {
    var f = e.target.files[0];
    if (!f) { return; }
    $("otc_fn").textContent = f.name;
    var rd = new FileReader();
    rd.onload = function () {
      var text = String(rd.result).replace(/^\uFEFF/, "");
      var lines = text.split(/\r?\n/).filter(function (l) { return l.trim().length > 0; });
      var rows = lines.slice(1).map(function (line) {
        var c = parseCSVLine(line);
        return { empid: norm(c[0]), atdate: norm(c[1]), reason: norm(c[2]), remarks: (c[3] || "").trim() };
      }).filter(function (r) { return r.empid.length > 0; });

      var total = rows.length, done = 0, rej = 0, i = 0;
      results = [];
      $("otc_list").innerHTML = "";
      $("otc_list").style.display = "none";
      $("otc_rep").disabled = true;
      $("otc_rep").style.opacity = "0.5";
      $("otc_total").textContent = total;
      $("otc_done").textContent = 0;
      $("otc_rej").textContent = 0;
      var pageFmt = detectPageFmt();
      var allRows = document.querySelectorAll("table tbody tr, table tr");

      function finish() {
        $("otc_pct").textContent = "100%";
        $("otc_bar").style.width = "100%";
        $("otc_msg").textContent = "Completed - " + done + " updated, " + rej + " rejected. Progress report downloaded.";
        $("otc_rep").disabled = false;
        $("otc_rep").style.opacity = "1";
        if (results.length) { downloadReport(); }
      }

      function next() {
        if (i >= total) { finish(); return; }
        var row = rows[i];
        var pct = Math.floor((i / total) * 100);
        $("otc_pct").textContent = pct + "%";
        $("otc_bar").style.width = pct + "%";
        $("otc_msg").textContent = "Processing " + (i + 1) + " of " + total + " - ID: " + row.empid;
        i++;

        var found = false, empSeen = false, seenDates = [], note = "";
        allRows.forEach(function (tr) {
          if (found) { return; }
          var es = tr.querySelector('[id="lbl_EmpID"]');
          if (!es || txt(es) !== row.empid) { return; }
          empSeen = true;
          if (row.atdate) {
            var dl = tr.querySelector('[id="lnk_btnAtDate"]');
            if (!dl) { return; }
            var ds = txt(dl);
            if (seenDates.length < 5) { seenDates.push(ds); }
            if (!datesMatch(row.atdate, ds, pageFmt)) { return; }
          }
          var cb = tr.querySelector("input[type='checkbox']");
          if (cb && !cb.checked) {
            cb.checked = true;
            cb.dispatchEvent(new Event("change", { bubbles: true }));
          }
          if (row.reason) {
            var sel = tr.querySelector('select[id="gv_ddl_Reasontype"]');
            if (sel) {
              var opts = sel.options, matched = false, k;
              for (k = 0; k < opts.length; k++) {
                if (opts[k].text.trim().toLowerCase() === row.reason.toLowerCase()) { sel.selectedIndex = k; matched = true; break; }
              }
              if (!matched) {
                for (k = 0; k < opts.length; k++) {
                  if (opts[k].text.toLowerCase().indexOf(row.reason.toLowerCase()) !== -1) { sel.selectedIndex = k; matched = true; break; }
                }
              }
              if (matched) { sel.dispatchEvent(new Event("change", { bubbles: true })); }
              else { note = "reason not found in dropdown: " + row.reason; }
            } else { note = "reason dropdown not found"; }
          }
          var rem = tr.querySelector('input[id="gv_tb_Remarks"]');
          if (rem) {
            rem.value = row.remarks;
            rem.dispatchEvent(new Event("input", { bubbles: true }));
            rem.dispatchEvent(new Event("change", { bubbles: true }));
          }
          found = true;
        });

        var res = { empid: row.empid, atdate: row.atdate, reason: row.reason, remarks: row.remarks };
        if (found) {
          done++;
          res.status = "Updated";
          res.detail = note;
        } else {
          rej++;
          res.status = "Rejected";
          res.detail = !empSeen ? "Emp ID not found on this page"
            : "Date not matched. Dates on page for this Emp: " + (seenDates.join(" / ") || "none");
        }
        results.push(res);
        addLine(res);
        $("otc_done").textContent = done;
        $("otc_rej").textContent = rej;
        setTimeout(next, 300);
      }
      next();
    };
    rd.readAsText(f);
    e.target.value = "";
  };
})();
