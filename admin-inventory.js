/* ============================================================================
   CONTROLADOR DO MÓDULO INVENTÁRIO & EMPRÉSTIMOS (ESTILO BIBLIOTECA) - ADMIN
   Item, Código, Quantidade, Estado (Novo / Bom / Avariado),
   Item de Campeonato (Sim/Não), Pode ser emprestado (Sim/Não) + Empréstimos
   ============================================================================ */

(function () {
  const PStore = window.PlatformStore;
  const U = window.RifaStore && window.RifaStore.utils;
  if (!PStore || !U) return;

  const $ = (id) => document.getElementById(id);

  const iState = {
    loaded: false,
    items: [],
    loans: [],
    activeTab: "items", // 'items' | 'loans'
    itemFilter: "all",  // 'all' | 'loaned' | 'championship' | 'avariado' | 'lendable'
    loanFilter: "loaned", // 'loaned' | 'returned' | 'all'
    search: ""
  };

  /* ---------------- Escuta eventos globais do Admin ---------------- */
  window.addEventListener("bv-admin-logged-in", () => {
    loadInventoryData();
  });

  window.addEventListener("bv-admin-module-change", (e) => {
    if (e.detail === "inventory" && !iState.loaded) {
      loadInventoryData();
    }
  });

  async function loadInventoryData() {
    try {
      const [items, loans] = await Promise.all([
        PStore.listInventoryItems(),
        PStore.listInventoryLoans()
      ]);
      iState.items = items;
      iState.loans = loans;
      iState.loaded = true;
      renderInventoryAll();
    } catch (err) {
      console.error("Erro ao carregar inventário:", err);
      const list = $("invItemsList");
      if (list) {
        list.innerHTML = `<div class="rf-empty">Inventário aguardando configuração no banco de dados ou erro ao carregar: ${U.escapeHTML(err.message)}</div>`;
      }
    }
  }

  function getActiveLoanedQtyByItem() {
    const map = new Map();
    iState.loans.forEach((l) => {
      if (l.status === "loaned") {
        map.set(l.item_id, (map.get(l.item_id) || 0) + (Number(l.quantity) || 1));
      }
    });
    return map;
  }

  function getActiveBorrowersByItem() {
    const map = new Map();
    iState.loans.forEach((l) => {
      if (l.status === "loaned") {
        const arr = map.get(l.item_id) || [];
        arr.push(`${l.borrower_name} (${l.quantity}x)`);
        map.set(l.item_id, arr);
      }
    });
    return map;
  }

  function suggestNextCode() {
    let maxNum = 0;
    iState.items.forEach((it) => {
      const m = String(it.code || "").match(/(\d+)$/);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    });
    return `BV-${String(maxNum + 1).padStart(3, "0")}`;
  }

  function renderInventoryAll() {
    renderInventoryKpis();
    renderInventoryItems();
    renderInventoryLoans();
  }

  function renderInventoryKpis() {
    const loanedMap = getActiveLoanedQtyByItem();
    let totalUnits = 0;
    let totalLoanedUnits = 0;
    let champCount = 0;
    let damagedCount = 0;

    iState.items.forEach((it) => {
      totalUnits += Number(it.quantity || 0);
      totalLoanedUnits += loanedMap.get(it.id) || 0;
      if (it.is_championship_item) champCount++;
      if (it.condition === "avariado") damagedCount++;
    });

    const activeLoansCount = iState.loans.filter((l) => l.status === "loaned").length;

    if ($("invKpiTotal")) $("invKpiTotal").textContent = String(iState.items.length);
    if ($("invKpiTotalSub")) $("invKpiTotalSub").textContent = `${totalUnits} unidade(s) no patrimônio`;
    if ($("invKpiLoaned")) $("invKpiLoaned").textContent = String(totalLoanedUnits);
    if ($("invKpiLoanedSub")) $("invKpiLoanedSub").textContent = `${activeLoansCount} empréstimo(s) ativo(s)`;
    if ($("invKpiChamp")) $("invKpiChamp").textContent = String(champCount);
    if ($("invKpiChampSub")) $("invKpiChampSub").textContent = "Itens oficiais de campeonato";
    if ($("invKpiDamaged")) $("invKpiDamaged").textContent = String(damagedCount);
    if ($("invKpiDamagedSub")) $("invKpiDamagedSub").textContent = "Atenção / manutenção";

    const badge = $("invActiveLoansBadge");
    if (badge) {
      if (activeLoansCount > 0) {
        badge.textContent = String(activeLoansCount);
        badge.classList.remove("rf-hidden");
      } else {
        badge.classList.add("rf-hidden");
      }
    }
  }

  function renderInventoryItems() {
    const list = $("invItemsList");
    if (!list) return;

    const loanedMap = getActiveLoanedQtyByItem();
    const borrowersMap = getActiveBorrowersByItem();
    const q = iState.search.trim().toLowerCase();

    const filtered = iState.items.filter((it) => {
      const loanedQty = loanedMap.get(it.id) || 0;
      if (iState.itemFilter === "loaned" && loanedQty === 0) return false;
      if (iState.itemFilter === "championship" && !it.is_championship_item) return false;
      if (iState.itemFilter === "avariado" && it.condition !== "avariado") return false;
      if (iState.itemFilter === "lendable" && !it.can_lend) return false;
      if (!q) return true;
      const borrowers = (borrowersMap.get(it.id) || []).join(" ");
      const hay = [it.code, it.name, it.category, it.notes, borrowers].join(" ").toLowerCase();
      return hay.includes(q);
    });

    if (filtered.length === 0) {
      list.innerHTML = `<div class="rf-empty">Nenhum item encontrado no inventário. Clique em <strong>+ Novo Item</strong> para catalogar bolas, flags, tendas, uniformes ou equipamentos do time.</div>`;
      return;
    }

    list.innerHTML = filtered.map((it) => {
      const total = Number(it.quantity || 0);
      const loaned = loanedMap.get(it.id) || 0;
      const available = Math.max(0, total - loaned);
      const borrowers = borrowersMap.get(it.id) || [];

      const condPill = it.condition === "avariado"
        ? `<span class="rf-pill rf-pill--rejected">Avariado</span>`
        : it.condition === "bom"
          ? `<span class="rf-pill rf-pill--pending" style="background:rgba(59,130,246,0.16);color:#93C5FD;border-color:rgba(59,130,246,0.35);">Bom estado</span>`
          : `<span class="rf-pill rf-pill--paid">Novo</span>`;

      const champPill = it.is_championship_item
        ? `<span class="fin-cat-tag" style="background:rgba(212,160,23,0.22);color:#F2C94C;">Campeonato: Sim</span>`
        : `<span class="fin-cat-tag" style="background:rgba(255,255,255,0.06);color:#A3A3A3;">Campeonato: Não</span>`;

      const lendPill = it.can_lend
        ? `<span class="fin-cat-tag" style="background:rgba(34,197,94,0.14);color:#4ADE80;">Emprestável: Sim</span>`
        : `<span class="fin-cat-tag" style="background:rgba(239,68,68,0.14);color:#FCA5A5;">Emprestável: Não</span>`;

      const cardCls = it.condition === "avariado"
        ? "fin-row-card fin-row-card--expense"
        : loaned > 0
          ? "fin-row-card fin-row-card--pending"
          : "fin-row-card fin-row-card--income";

      const lendBtn = it.can_lend && available > 0
        ? `<button type="button" class="ad-btn-approve btn-inv-lend" data-id="${it.id}">Emprestar</button>`
        : `<button type="button" class="rf-btn-outline" disabled style="padding:0.45rem 0.78rem;font-size:0.72rem;opacity:0.45;cursor:not-allowed;">${it.can_lend ? "Sem estoque" : "Bloqueado"}</button>`;

      return `
        <article class="${cardCls}">
          <div class="fin-row-main">
            <div class="fin-row-title">
              <span style="color:var(--ad-gold);font-family:'Bebas Neue',sans-serif;letter-spacing:0.06em;margin-right:0.45rem;">[${U.escapeHTML(it.code)}]</span>
              ${U.escapeHTML(it.name)}
            </div>
            <div class="fin-row-meta">
              <span class="fin-cat-tag">${U.escapeHTML(it.category || "Equipamento")}</span>
              ${condPill}
              ${champPill}
              ${lendPill}
              <span>Qtd: <strong>${available} disponível</strong> / ${total} total${loaned > 0 ? ` (${loaned} emprestado)` : ""}</span>
              ${borrowers.length ? `<span style="color:#FBBF24;font-weight:700;">Com: ${U.escapeHTML(borrowers.join(", "))}</span>` : ""}
              ${it.notes ? `<span>Obs.: ${U.escapeHTML(it.notes)}</span>` : ""}
            </div>
          </div>
          <div class="fin-row-right">
            <div class="ad-btn-group">
              ${lendBtn}
              <button type="button" class="rf-btn-outline btn-inv-edit" data-id="${it.id}" style="padding:0.45rem 0.8rem;font-size:0.72rem;">Editar</button>
              <button type="button" class="ad-btn-reject btn-inv-del" data-id="${it.id}" style="padding:0.46rem 0.72rem;font-size:0.72rem;">×</button>
            </div>
          </div>
        </article>
      `;
    }).join("");

    list.querySelectorAll(".btn-inv-lend").forEach((btn) => {
      btn.addEventListener("click", () => {
        const it = iState.items.find((x) => x.id === btn.dataset.id);
        if (it) openLoanModal(it);
      });
    });

    list.querySelectorAll(".btn-inv-edit").forEach((btn) => {
      btn.addEventListener("click", () => {
        const it = iState.items.find((x) => x.id === btn.dataset.id);
        if (it) openItemModal(it);
      });
    });

    list.querySelectorAll(".btn-inv-del").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const it = iState.items.find((x) => x.id === btn.dataset.id);
        if (!it) return;
        if (!window.confirm(`Excluir o item "[${it.code}] ${it.name}" e todo o histórico de empréstimos dele?`)) return;
        try {
          await PStore.deleteInventoryItem(it.id);
          await loadInventoryData();
        } catch (err) {
          alert(err.message);
        }
      });
    });
  }

  function renderInventoryLoans() {
    const list = $("invLoansList");
    if (!list) return;

    const q = iState.search.trim().toLowerCase();
    const filtered = iState.loans.filter((l) => {
      if (iState.loanFilter !== "all" && l.status !== iState.loanFilter) return false;
      if (!q) return true;
      const itemLabel = l.item ? `${l.item.code} ${l.item.name}` : "";
      return [l.borrower_name, itemLabel, l.notes].join(" ").toLowerCase().includes(q);
    });

    if (filtered.length === 0) {
      list.innerHTML = `<div class="rf-empty">Nenhum empréstimo encontrado neste filtro.</div>`;
      return;
    }

    list.innerHTML = filtered.map((l) => {
      const isActive = l.status === "loaned";
      const itemTitle = l.item ? `[${l.item.code}] ${l.item.name}` : "Item";
      const pill = isActive
        ? `<span class="rf-pill rf-pill--pending">Emprestado</span>`
        : `<span class="rf-pill rf-pill--paid">Devolvido em ${U.formatDateTimeBR(l.returned_at)}</span>`;

      const wa = l.borrower_whatsapp
        ? `<a href="https://wa.me/55${U.onlyDigits(l.borrower_whatsapp)}" target="_blank" rel="noopener noreferrer" style="color:#4ADE80;text-decoration:none;font-weight:600;">${U.formatPhone(l.borrower_whatsapp)} ↗</a>`
        : "";

      return `
        <article class="fin-row-card ${isActive ? "fin-row-card--pending" : "fin-row-card--income"}">
          <div class="fin-row-main">
            <div class="fin-row-title">${U.escapeHTML(itemTitle)} — <strong>${U.escapeHTML(l.borrower_name)}</strong> (${l.quantity}x)</div>
            <div class="fin-row-meta">
              <span>Retirada: ${U.formatDateBR(l.loan_date)}</span>
              ${l.due_date ? `<span>Previsão: ${U.formatDateBR(l.due_date)}</span>` : ""}
              ${wa}
              ${pill}
              ${l.return_condition ? `<span>Retorno: ${U.escapeHTML(l.return_condition)}</span>` : ""}
              ${l.notes ? `<span>Obs.: ${U.escapeHTML(l.notes)}</span>` : ""}
            </div>
          </div>
          <div class="fin-row-right">
            <div class="ad-btn-group">
              ${isActive ? `<button type="button" class="ad-btn-approve btn-loan-return" data-id="${l.id}">Registrar Devolução</button>` : ""}
              <button type="button" class="ad-btn-reject btn-loan-del" data-id="${l.id}" style="padding:0.46rem 0.72rem;font-size:0.72rem;">×</button>
            </div>
          </div>
        </article>
      `;
    }).join("");

    list.querySelectorAll(".btn-loan-return").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const cond = window.prompt("Confirmar devolução do item? Se quiser, informe o estado na devolução (ex.: OK, Novo, Avariado):", "OK / Sem avarias");
        if (cond === null) return;
        try {
          await PStore.returnInventoryLoan(btn.dataset.id, cond);
          await loadInventoryData();
        } catch (err) {
          alert(err.message);
        }
      });
    });

    list.querySelectorAll(".btn-loan-del").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!window.confirm("Excluir este registro de empréstimo?")) return;
        try {
          await PStore.deleteInventoryLoan(btn.dataset.id);
          await loadInventoryData();
        } catch (err) {
          alert(err.message);
        }
      });
    });
  }

  /* ---------------- Modal Novo / Editar Item ---------------- */
  function openItemModal(item) {
    $("invItemError").classList.remove("visible");
    $("invItemModalTitle").textContent = item ? "EDITAR ITEM DO INVENTÁRIO" : "NOVO ITEM NO INVENTÁRIO";
    $("iiEditId").value = item ? item.id : "";
    $("iiCode").value = item ? item.code : suggestNextCode();
    $("iiName").value = item ? item.name : "";
    $("iiCategory").value = item ? (item.category || "Equipamento") : "Equipamento";
    $("iiQuantity").value = item ? item.quantity : 1;
    $("iiCondition").value = item ? item.condition : "novo";
    $("iiChamp").value = item ? String(Boolean(item.is_championship_item)) : "false";
    $("iiCanLend").value = item ? String(item.can_lend !== false) : "true";
    $("iiNotes").value = item ? (item.notes || "") : "";
    $("invItemModal").classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeItemModal() {
    $("invItemModal").classList.remove("open");
    document.body.style.overflow = "";
  }

  /* ---------------- Modal Emprestar Item ---------------- */
  function openLoanModal(item) {
    const loanedMap = getActiveLoanedQtyByItem();
    const available = Math.max(0, Number(item.quantity || 0) - (loanedMap.get(item.id) || 0));
    $("invLoanError").classList.remove("visible");
    $("invLoanForm").reset();
    $("ilItemId").value = item.id;
    $("invLoanItemSummary").textContent = `[${item.code}] ${item.name} • Disponível: ${available} unidade(s)`;
    $("ilQuantity").value = "1";
    $("ilQuantity").max = String(Math.max(1, available));
    $("ilDate").value = PStore.todayISO();
    $("invLoanModal").classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeLoanModal() {
    $("invLoanModal").classList.remove("open");
    document.body.style.overflow = "";
  }

  /* ---------------- Listeners ---------------- */
  if ($("btnOpenNewInvItem")) $("btnOpenNewInvItem").addEventListener("click", () => openItemModal(null));
  if ($("btnRefreshInventory")) $("btnRefreshInventory").addEventListener("click", () => loadInventoryData());
  if ($("closeInvItemModal")) $("closeInvItemModal").addEventListener("click", closeItemModal);
  if ($("invItemModal")) {
    $("invItemModal").addEventListener("click", (e) => {
      if (e.target === $("invItemModal")) closeItemModal();
    });
  }

  if ($("closeInvLoanModal")) $("closeInvLoanModal").addEventListener("click", closeLoanModal);
  if ($("invLoanModal")) {
    $("invLoanModal").addEventListener("click", (e) => {
      if (e.target === $("invLoanModal")) closeLoanModal();
    });
  }
  if ($("ilBorrowerWhatsapp")) {
    $("ilBorrowerWhatsapp").addEventListener("input", (e) => {
      e.target.value = U.formatPhone(e.target.value);
    });
  }

  if ($("invItemForm")) {
    $("invItemForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      $("invItemError").classList.remove("visible");
      const btn = $("btnSaveInvItem");
      btn.disabled = true;
      try {
        await PStore.saveInventoryItem({
          id: $("iiEditId").value || null,
          code: $("iiCode").value,
          name: $("iiName").value,
          category: $("iiCategory").value,
          quantity: $("iiQuantity").value,
          condition: $("iiCondition").value,
          is_championship_item: $("iiChamp").value === "true",
          can_lend: $("iiCanLend").value === "true",
          notes: $("iiNotes").value
        });
        closeItemModal();
        await loadInventoryData();
      } catch (err) {
        $("invItemError").textContent = err.message || "Erro ao salvar item.";
        $("invItemError").classList.add("visible");
      } finally {
        btn.disabled = false;
      }
    });
  }

  if ($("invLoanForm")) {
    $("invLoanForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      $("invLoanError").classList.remove("visible");
      const btn = $("btnSaveInvLoan");
      btn.disabled = true;
      try {
        const itemId = $("ilItemId").value;
        const item = iState.items.find((x) => x.id === itemId);
        const loanedMap = getActiveLoanedQtyByItem();
        const available = item ? Math.max(0, Number(item.quantity || 0) - (loanedMap.get(item.id) || 0)) : 0;
        const qty = Number($("ilQuantity").value) || 1;
        if (qty > available) {
          throw new Error(`Quantidade indisponível. Estoque livre atual: ${available}.`);
        }

        await PStore.createInventoryLoan({
          itemId,
          borrowerName: $("ilBorrowerName").value,
          borrowerWhatsapp: $("ilBorrowerWhatsapp").value,
          quantity: qty,
          loanDate: $("ilDate").value,
          dueDate: $("ilDueDate").value || null,
          notes: $("ilNotes").value
        });
        closeLoanModal();
        await loadInventoryData();
      } catch (err) {
        $("invLoanError").textContent = err.message || "Erro ao registrar empréstimo.";
        $("invLoanError").classList.add("visible");
      } finally {
        btn.disabled = false;
      }
    });
  }

  document.querySelectorAll("[data-invtab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.invtab;
      iState.activeTab = tab;
      document.querySelectorAll("[data-invtab]").forEach((b) => b.classList.toggle("active", b.dataset.invtab === tab));
      $("invTabItems").classList.toggle("rf-hidden", tab !== "items");
      $("invTabLoans").classList.toggle("rf-hidden", tab !== "loans");
    });
  });

  document.querySelectorAll("[data-invfilter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-invfilter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      iState.itemFilter = btn.dataset.invfilter;
      renderInventoryItems();
    });
  });

  document.querySelectorAll("[data-loanfilter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-loanfilter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      iState.loanFilter = btn.dataset.loanfilter;
      renderInventoryLoans();
    });
  });

  if ($("invSearch")) {
    $("invSearch").addEventListener("input", (e) => {
      iState.search = e.target.value;
      renderInventoryItems();
      renderInventoryLoans();
    });
  }
})();
