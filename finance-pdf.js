/* ============================================================================
   GERADOR DE PRESTAÇÃO DE CONTAS EM PDF - TREMEMBÉ BIG VALLEY
   Utiliza jsPDF + jspdf-autotable (CDN) para download direto em .pdf
   ============================================================================ */

(function () {
  function fmtMoney(v) {
    return Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function fmtDate(iso) {
    if (!iso) return "-";
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
  }

  window.exportFinancePDF = function exportFinancePDF({
    periodLabel,
    cashBalance,
    periodIncome,
    periodExpense,
    pendingExpenses,
    transactions,
    anonymizeAthletes = true
  }) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      alert("Biblioteca de PDF ainda carregando. Aguarde 2 segundos e tente novamente.");
      return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 14;

    // Cabeçalho Dark + Gold
    doc.setFillColor(10, 10, 10);
    doc.rect(0, 0, pageW, 34, "F");
    doc.setFillColor(212, 160, 23);
    doc.rect(0, 34, pageW, 2, "F");

    doc.setTextColor(212, 160, 23);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("TREMEMBE BIG VALLEY  •  FLAG FOOTBALL FEMININO", margin, 11);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.text("PRESTACAO DE CONTAS", margin, 21);

    doc.setTextColor(210, 210, 210);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    const modeTag = anonymizeAthletes ? "Portal da Transparencia (Atletas Anonimizadas)" : "Relatorio Interno Diretoria";
    doc.text(`Periodo: ${periodLabel}   |   ${modeTag}`, margin, 29);

    doc.setTextColor(180, 180, 180);
    doc.setFontSize(8);
    const nowStr = new Date().toLocaleString("pt-BR");
    doc.text(`Emitido em: ${nowStr}`, pageW - margin, 29, { align: "right" });

    // 4 Blocos de Resumo Financeiro
    const yCards = 42;
    const gap = 3.5;
    const cardW = (pageW - margin * 2 - gap * 3) / 4;
    const cards = [
      { label: "SALDO EM CAIXA", val: fmtMoney(cashBalance), bg: [212, 160, 23], txt: [10, 10, 10], sub: [30, 30, 30] },
      { label: "ENTRADAS (PERIODO)", val: fmtMoney(periodIncome), bg: [240, 253, 244], txt: [22, 101, 52], sub: [55, 65, 81] },
      { label: "SAIDAS (PERIODO)", val: fmtMoney(periodExpense), bg: [254, 242, 242], txt: [153, 27, 27], sub: [55, 65, 81] },
      { label: "A PAGAR / PARCELAS", val: fmtMoney(pendingExpenses), bg: [255, 251, 235], txt: [146, 64, 14], sub: [55, 65, 81] }
    ];

    cards.forEach((c, idx) => {
      const x = margin + idx * (cardW + gap);
      doc.setFillColor(...c.bg);
      doc.roundedRect(x, yCards, cardW, 20, 2.5, 2.5, "F");
      doc.setTextColor(...c.sub);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.8);
      doc.text(c.label, x + 3, yCards + 6.5);
      doc.setTextColor(...c.txt);
      doc.setFontSize(11);
      doc.text(c.val, x + 3, yCards + 15);
    });

    const normalized = (transactions || [])
      .map((t) => {
        const isFee = t.type === "income" && (t.is_athlete_fee || t.athlete_id || String(t.category || "").toLowerCase().includes("mensalidade"));
        const cat = isFee && anonymizeAthletes ? "Mensalidade Atleta" : (t.category || "-");
        const desc = isFee && anonymizeAthletes ? "Mensalidade Atleta" : (t.description || "-");
        return {
          ...t,
          _cat: cat,
          _desc: desc
        };
      })
      .sort((a, b) => {
        const da = String(a.transaction_date || "");
        const db = String(b.transaction_date || "");
        if (da !== db) return da.localeCompare(db);
        return String(a.created_at || "").localeCompare(String(b.created_at || ""));
      });

    const incomes = normalized.filter((t) => t.type === "income");
    const expenses = normalized.filter((t) => t.type === "expense");

    let cursorY = yCards + 28;

    // Tabela de Entradas
    doc.setTextColor(10, 10, 10);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(`ENTRADAS (${incomes.length})`, margin, cursorY);

    doc.autoTable({
      startY: cursorY + 3,
      margin: { left: margin, right: margin },
      head: [["Data", "Categoria", "Descricao", "Status", "Valor"]],
      body: incomes.length
        ? incomes.map((t) => [
            fmtDate(t.transaction_date),
            t._cat,
            t._desc,
            t.status === "paid" ? "Confirmado" : "Pendente",
            fmtMoney(t.amount)
          ])
        : [["-", "-", "Nenhuma entrada registrada neste periodo.", "-", fmtMoney(0)]],
      styles: { fontSize: 8.5, cellPadding: 2.6, textColor: [30, 30, 30] },
      headStyles: { fillColor: [20, 20, 20], textColor: [212, 160, 23], fontStyle: "bold" },
      alternateRowStyles: { fillColor: [248, 248, 248] },
      columnStyles: { 4: { halign: "right", fontStyle: "bold" } }
    });

    cursorY = doc.lastAutoTable.finalY + 10;
    if (cursorY > 250) {
      doc.addPage();
      cursorY = 20;
    }

    // Tabela de Saídas / Despesas
    doc.setTextColor(10, 10, 10);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(`SAIDAS E DESPESAS (${expenses.length})`, margin, cursorY);

    doc.autoTable({
      startY: cursorY + 3,
      margin: { left: margin, right: margin },
      head: [["Data", "Categoria", "Destinacao / Descricao", "Status", "Valor"]],
      body: expenses.length
        ? expenses.map((t) => [
            fmtDate(t.transaction_date),
            t._cat,
            t._desc,
            t.status === "paid" ? "Pago" : "A pagar",
            fmtMoney(t.amount)
          ])
        : [["-", "-", "Nenhuma saida registrada neste periodo.", "-", fmtMoney(0)]],
      styles: { fontSize: 8.5, cellPadding: 2.6, textColor: [30, 30, 30] },
      headStyles: { fillColor: [20, 20, 20], textColor: [212, 160, 23], fontStyle: "bold" },
      alternateRowStyles: { fillColor: [248, 248, 248] },
      columnStyles: { 4: { halign: "right", fontStyle: "bold" } }
    });

    // Rodapé em todas as páginas
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      const h = doc.internal.pageSize.getHeight();
      doc.setDrawColor(220, 220, 220);
      doc.line(margin, h - 12, pageW - margin, h - 12);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(110, 110, 110);
      doc.text("#CarcaraDoVale  •  Tremembe Big Valley - Prestacao de Contas Oficial", margin, h - 7);
      doc.text(`Pagina ${i} de ${pageCount}`, pageW - margin, h - 7, { align: "right" });
    }

    const safeSlug = String(periodLabel || "geral").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const suffix = anonymizeAthletes ? "transparencia" : "diretoria";
    doc.save(`prestacao-de-contas-big-valley-${safeSlug}-${suffix}.pdf`);
  };
})();
