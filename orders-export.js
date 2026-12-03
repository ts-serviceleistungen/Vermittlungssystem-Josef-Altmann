// Excel-Auswertung direkt im Bereich „Aufträge“.
// Die Auftragsart wird aus dem bestehenden Feld „bereich“ gelesen und dynamisch angeboten.
(function () {
  function orderExportYears() {
    return [...new Set((orders || []).map(o => String(orderMonth(o) || '').slice(0, 4)).filter(y => /^\d{4}$/.test(y)))]
      .sort((a, b) => b.localeCompare(a));
  }

  function orderExportTypes() {
    return [...new Set((orders || []).map(o => String(o.bereich || '').trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'de'));
  }

  window.renderOrders = function renderOrdersWithExcelExport() {
    const years = orderExportYears();
    const types = orderExportTypes();
    const exportPanel = `
      <section class="panel" style="margin-bottom:16px">
        <div class="panel-title-row" style="align-items:flex-start;gap:14px;flex-wrap:wrap">
          <div>
            <h3 style="margin:0 0 5px">Excel-Auswertung der Aufträge</h3>
            <p class="muted" style="margin:0">Alle Aufträge exportieren – mit Filter nach Auftragsart und Jahr. Die Auftragsarten werden aus den vorhandenen Aufträgen übernommen.</p>
          </div>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            <label style="min-width:190px">Auftragsart
              <select id="ordersExcelType" aria-label="Auftragsart für Excel-Auswertung">
                <option value="ALL">Alle Auftragsarten</option>
                ${types.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}
              </select>
            </label>
            <label style="min-width:130px">Jahr
              <select id="ordersExcelYear" aria-label="Jahr für Excel-Auswertung">
                <option value="ALL">Alle Jahre</option>
                ${years.map(y => `<option value="${esc(y)}">${esc(y)}</option>`).join('')}
              </select>
            </label>
            <button class="primary" type="button" id="ordersExcelDownload">Excel herunterladen</button>
          </div>
        </div>
        <p class="muted" id="ordersExcelHint" style="margin:12px 0 0">${(orders || []).length} Aufträge vorhanden. Stornierte und offene Aufträge bleiben in der Auftragsliste enthalten.</p>
      </section>`;
    const body = exportPanel + `
      <div class="toolbar">
        <input id="orderSearch" placeholder="Aufträge suchen…" oninput="filterOrders()">
        <button class="primary" onclick="newOrder()">+ Neuer Auftrag</button>
      </div>
      <div id="ordersTable">${orderTable(orders)}</div>`;
    $('#main').innerHTML = page('Aufträge', body);

    const typeSelect = document.getElementById('ordersExcelType');
    const yearSelect = document.getElementById('ordersExcelYear');
    const hint = document.getElementById('ordersExcelHint');
    const updateHint = () => {
      const type = typeSelect.value;
      const year = yearSelect.value;
      const count = (orders || []).filter(o =>
        (type === 'ALL' || String(o.bereich || '').trim() === type) &&
        (year === 'ALL' || String(orderMonth(o) || '').slice(0, 4) === year)
      ).length;
      hint.textContent = count + ' passende Aufträge. Alle Status einschließlich „Storniert“ werden in der Auftragsliste berücksichtigt.';
    };
    typeSelect.addEventListener('change', updateHint);
    yearSelect.addEventListener('change', updateHint);
    document.getElementById('ordersExcelDownload').addEventListener('click', exportOrdersExcel);
  };

  window.exportOrdersExcel = function exportOrdersExcel() {
    if (!isAdmin()) {
      alert('Der Excel-Export ist nur für Administratoren verfügbar.');
      return;
    }
    if (!window.XLSX) {
      alert('Die Excel-Bibliothek konnte nicht geladen werden. Bitte Seite neu laden und erneut versuchen.');
      return;
    }

    const type = document.getElementById('ordersExcelType')?.value || 'ALL';
    const year = document.getElementById('ordersExcelYear')?.value || 'ALL';
    const selected = (orders || []).filter(o =>
      (type === 'ALL' || String(o.bereich || '').trim() === type) &&
      (year === 'ALL' || String(orderMonth(o) || '').slice(0, 4) === year)
    );
    const selectedIds = new Set(selected.map(o => String(o.id)));
    // Wiederkehrende Abrechnungsperioden bleiben einzeln sichtbar; die Auftragsliste zählt jeden Auftrag nur einmal.
    const financeEntries = (typeof buildExcelReportEntries === 'function' ? buildExcelReportEntries() : [])
      .filter(e => selectedIds.has(String(e.orderId)) && (year === 'ALL' || e.year === year) && (type === 'ALL' || e.area === type));

    const total = (list, key) => list.reduce((sum, item) => sum + Number(item[key] || 0), 0);
    const active = selected.filter(o => o.status !== 'Storniert');
    const commissions = total(financeEntries, 'commission');
    const paid = total(financeEntries.filter(e => e.paid), 'commission');
    const wb = XLSX.utils.book_new();
    wb.Props = { Title: 'Auftragsauswertung – Josef Altmann', Subject: 'Aufträge, Firmen und Vermittlungsprovisionen', Author: 'Vermittlungssystem Josef Altmann', Company: 'Josef Altmann' };
    const addSheet = (name, data, widths) => {
      // Leere Auswertungen erhalten einen Hinweis statt eines komplett leeren Tabellenblatts.
      const sheetData = data.length ? data : [{ Hinweis: 'Für die gewählten Filter sind keine Daten vorhanden.' }];
      const ws = XLSX.utils.json_to_sheet(sheetData);
      const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:A1');
      const headerStyle = {
        font: { name: 'Aptos', bold: true, color: { rgb: 'FFFFFF' }, sz: 11 },
        fill: { patternType: 'solid', fgColor: { rgb: '89939B' } },
        alignment: { vertical: 'center', horizontal: 'left', wrapText: true },
        border: {
          bottom: { style: 'medium', color: { rgb: 'C6A15B' } },
          top: { style: 'thin', color: { rgb: 'D9DEE2' } }
        }
      };
      const stripeStyle = {
        fill: { patternType: 'solid', fgColor: { rgb: 'EEF1F3' } },
        font: { name: 'Aptos', color: { rgb: '263746' }, sz: 10 },
        border: { bottom: { style: 'hair', color: { rgb: 'D9DEE2' } } }
      };
      const normalStyle = {
        fill: { patternType: 'solid', fgColor: { rgb: 'FFFFFF' } },
        font: { name: 'Aptos', color: { rgb: '263746' }, sz: 10 },
        border: { bottom: { style: 'hair', color: { rgb: 'E3E7EA' } } }
      };
      for (let C = range.s.c; C <= range.e.c; C++) {
        const cell = ws[XLSX.utils.encode_cell({ r: 0, c: C })];
        if (cell) cell.s = headerStyle;
      }
      for (let R = 1; R <= range.e.r; R++) {
        for (let C = range.s.c; C <= range.e.c; C++) {
          const addr = XLSX.utils.encode_cell({ r: R, c: C });
          const cell = ws[addr];
          if (!cell) continue;
          cell.s = R % 2 === 0 ? stripeStyle : normalStyle;
          const header = String(ws[XLSX.utils.encode_cell({ r: 0, c: C })]?.v || '').toLowerCase();
          if (cell.t === 'n' && /(wert|umsatz|provision|betrag|volumen)/.test(header)) {
            cell.z = '#,##0.00 [$€-de-DE]';
            cell.s = { ...cell.s, alignment: { horizontal: 'right', vertical: 'center' } };
          } else if (cell.t === 'n' && /(anzahl|positionen|aufträge|jahr)/.test(header)) {
            cell.z = '#,##0';
          }
        }
      }
      if (widths) ws['!cols'] = widths.map(w => ({ wch: w }));
      ws['!rows'] = Array.from({ length: range.e.r + 1 }, (_, index) => ({ hpt: index === 0 ? 32 : 22 }));
      ws['!views'] = [{ state: 'frozen', ySplit: 1, topLeftCell: 'A2', activePane: 'bottomLeft' }];
      ws['!autofilter'] = { ref: ws['!ref'] };
      ws['!sheetView'] = { showGridLines: false };
      ws['!tabColor'] = { rgb: 'C6A15B' };
      XLSX.utils.book_append_sheet(wb, ws, name);
    };

    addSheet('Gesamtübersicht', [
      { Kennzahl: 'Auftragsart', Wert: type === 'ALL' ? 'Alle Auftragsarten' : type },
      { Kennzahl: 'Zeitraum', Wert: year === 'ALL' ? 'Alle Jahre' : year },
      { Kennzahl: 'Aufträge insgesamt', Wert: selected.length },
      { Kennzahl: 'Aktive Aufträge', Wert: active.length },
      { Kennzahl: 'Offene Aufträge', Wert: active.filter(o => !['Abgeschlossen', 'Abgerechnet'].includes(o.status)).length },
      { Kennzahl: 'Abgeschlossene Aufträge', Wert: active.filter(o => ['Abgeschlossen', 'Abgerechnet'].includes(o.status)).length },
      { Kennzahl: 'Stornierte Aufträge', Wert: selected.filter(o => o.status === 'Storniert').length },
      { Kennzahl: 'Auftragswert netto (alle Aufträge)', Wert: total(selected, 'auftragswert_netto') },
      { Kennzahl: 'Abrechnungspositionen', Wert: financeEntries.length },
      { Kennzahl: 'Vermittlungsprovision laut Abrechnung', Wert: commissions },
      { Kennzahl: 'Provision bezahlt', Wert: paid },
      { Kennzahl: 'Provision offen', Wert: commissions - paid },
      { Kennzahl: 'Hinweis', Wert: 'Die Auftragsliste enthält alle Aufträge einschließlich stornierter Aufträge. Provisionssummen beruhen auf nicht stornierten Abrechnungspositionen.' }
    ], [42, 100]);

    addSheet('Auftragsübersicht', selected.map(o => ({
      Auftragsnummer: o.auftragsnummer || '',
      Erstellt_am: o.erstellt_am || '',
      Geplanter_Beginn: o.geplanter_beginn || '',
      Auftragsart: o.bereich || '',
      Kunde: customerNameForOrder(o),
      Objektadresse: o.objekt_adresse || '',
      Ausführende_Firma: companyNameForOrder(o),
      Status: o.status || '',
      Priorität: o.prioritaet || '',
      Beschreibung: o.beschreibung || '',
      Auftragswert_netto: Number(o.auftragswert_netto || 0),
      Provision: Number(o.provision || 0),
      Provision_abgerechnet: o.provision_abgerechnet ? 'Ja' : 'Nein',
      Provision_bezahlt: o.provision_bezahlt ? 'Ja' : 'Nein',
      Rechnungsdatum: o.provisions_rechnungsdatum || '',
      Zahlungsdatum: o.provisions_zahlungsdatum || ''
    })), [18, 22, 20, 30, 28, 38, 30, 24, 14, 50, 20, 18, 20, 18, 18, 18]);

    const byCompany = new Map();
    financeEntries.forEach(e => {
      const key = String(e.companyId || 'unassigned');
      if (!byCompany.has(key)) byCompany.set(key, { Firma: e.company || 'Noch nicht zugeordnet', Abrechnungspositionen: 0, Auftragswert_netto: 0, Provision_gesamt: 0, Provision_bezahlt: 0, Provision_offen: 0 });
      const row = byCompany.get(key);
      row.Abrechnungspositionen++;
      row.Auftragswert_netto += Number(e.volume || 0);
      row.Provision_gesamt += Number(e.commission || 0);
      if (e.paid) row.Provision_bezahlt += Number(e.commission || 0);
      else row.Provision_offen += Number(e.commission || 0);
    });
    addSheet('Firmenauswertung', [...byCompany.values()].sort((a, b) => a.Firma.localeCompare(b.Firma, 'de')), [34, 24, 22, 22, 22, 22]);

    addSheet('Provisionsdetails', financeEntries.map(e => ({
      Monat: e.month, Quartal: e.quarter, Jahr: e.year, Auftragsnummer: e.orderNumber,
      Kunde: e.customer, Auftragsart: e.area, Firma: e.company, Status_Auftrag: e.status,
      Auftragswert_netto: e.volume, Vermittlungsprovision: e.commission,
      Provision_Status: e.paid ? 'Bezahlt' : 'Offen', Zahlungsdatum: e.paymentDate, Datenquelle: e.source
    })), [14, 14, 10, 18, 28, 28, 30, 24, 20, 24, 18, 18, 22]);

    const aggregate = (key, label) => {
      const map = new Map();
      financeEntries.forEach(e => {
        const value = key(e);
        if (!map.has(value)) map.set(value, { [label]: value, Abrechnungspositionen: 0, Auftragswert_netto: 0, Provision_gesamt: 0, Provision_bezahlt: 0, Provision_offen: 0 });
        const row = map.get(value);
        row.Abrechnungspositionen++;
        row.Auftragswert_netto += Number(e.volume || 0);
        row.Provision_gesamt += Number(e.commission || 0);
        if (e.paid) row.Provision_bezahlt += Number(e.commission || 0);
        else row.Provision_offen += Number(e.commission || 0);
      });
      return [...map.values()].sort((a, b) => String(a[label]).localeCompare(String(b[label])));
    };
    addSheet('Monatlich', aggregate(e => e.month, 'Monat'), [16, 24, 22, 22, 22, 22]);
    addSheet('Quartalsweise', aggregate(e => e.quarter, 'Quartal'), [16, 24, 22, 22, 22, 22]);
    addSheet('Jährlich', aggregate(e => e.year, 'Jahr'), [12, 24, 22, 22, 22, 22]);

    const safeType = type === 'ALL' ? 'alle-Auftragsarten' : type.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const safeYear = year === 'ALL' ? 'alle-Jahre' : year;
    XLSX.writeFile(wb, 'Josef-Altmann-Auftragsauswertung-' + safeType + '-' + safeYear + '.xlsx');
    showToast('Excel-Auswertung wurde erstellt.');
  };
})();

// Der Export ist ausschließlich im Menüpunkt „Aufträge“ vorgesehen.
// Die bisherige Export-Karte in „Firmen & Abrechnung“ wird dort ausgeblendet;
// alle übrigen Abrechnungsfunktionen bleiben unverändert.
const originalCompanyFinanceRenderer = window.renderCompanyFinance;
if (typeof originalCompanyFinanceRenderer === 'function') {
  window.renderCompanyFinance = function renderCompanyFinanceWithoutExcelCard() {
    originalCompanyFinanceRenderer();
    const oldExportCard = [...document.querySelectorAll('#main .panel')]
      .find(panel => panel.querySelector('h3')?.textContent.trim() === 'Excel-Auswertung');
    oldExportCard?.remove();
  };
}
