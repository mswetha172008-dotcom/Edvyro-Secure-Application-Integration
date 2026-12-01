(() => {
  "use strict";

  const PAGE_SIZE = 6;
  const NAME_PATTERN = /^\p{L}[\p{L}\p{M} .'-]{1,79}$/u;
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const PHONE_PATTERN = /^\+?[0-9][0-9 -]{8,18}[0-9]$/;

  const els = {
    search: document.getElementById("search"),
    domain: document.getElementById("domain"),
    filterForm: document.getElementById("filter-form"),
    status: document.getElementById("status"),
    state: document.getElementById("state"),
    results: document.getElementById("results"),
    pagination: document.getElementById("pagination"),
    pageInfo: document.getElementById("page-info"),
    prev: document.getElementById("prev-btn"),
    next: document.getElementById("next-btn"),
    dialog: document.getElementById("apply-dialog"),
    form: document.getElementById("apply-form"),
    subtitle: document.getElementById("apply-subtitle"),
    alert: document.getElementById("form-alert"),
    submit: document.getElementById("submit-btn"),
    cancel: document.getElementById("cancel-btn"),
    internshipId: document.getElementById("internship_id"),
  };
  const fieldNames = ["full_name", "email", "phone", "message"];

  let page = 1;
  let totalPages = 1;
  let loadToken = 0;
  let debounceTimer;
  let openerButton = null;

  // ---------- Network helpers ----------

  async function requestJson(url, options) {
    let response;
    try {
      response = await fetch(url, options);
    } catch (networkError) {
      const error = new Error("Network problem. Please check your connection.");
      error.network = true;
      throw error;
    }

    let payload = null;
    try {
      payload = await response.json();
    } catch (parseError) {
      payload = null;
    }

    if (!response.ok) {
      const apiError = payload && payload.error ? payload.error : null;
      const error = new Error(
        apiError ? apiError.message : `Request failed (${response.status})`
      );
      error.status = response.status;
      error.fields = apiError ? apiError.details : null;
      error.retryAfter = response.headers.get("Retry-After");
      throw error;
    }
    return payload;
  }

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function getWithRetry(url, attempts = 3) {
    let lastError;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        return await requestJson(url);
      } catch (error) {
        lastError = error;
        const retryable = error.network || error.status >= 500;
        if (!retryable || attempt === attempts) break;
        els.status.textContent = `Connection problem. Retrying (${attempt}/${attempts - 1})...`;
        await wait(500 * attempt);
      }
    }
    throw lastError;
  }

  // ---------- Listing: loading, empty and failure states ----------

  function setBusy(isBusy) {
    els.results.setAttribute("aria-busy", String(isBusy));
  }

  function showLoading() {
    setBusy(true);
    els.state.hidden = true;
    els.pagination.hidden = true;
    els.status.textContent = "Loading internships...";
    els.results.replaceChildren();
    for (let i = 0; i < 3; i += 1) {
      const placeholder = document.createElement("div");
      placeholder.className = "skeleton";
      placeholder.setAttribute("aria-hidden", "true");
      els.results.appendChild(placeholder);
    }
  }

  function showState(type, title, text, retry) {
    els.results.replaceChildren();
    els.pagination.hidden = true;
    els.state.dataset.type = type;
    const heading = document.createElement("h2");
    heading.textContent = title;
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    els.state.replaceChildren(heading, paragraph);
    if (retry) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Try again";
      button.addEventListener("click", retry);
      els.state.appendChild(button);
    }
    els.state.hidden = false;
  }

  function showFailure(error) {
    setBusy(false);
    els.status.textContent = "";
    const message =
      error.status === 429
        ? "Too many requests. Please wait a moment and try again."
        : "We could not load the internships. Please try again.";
    showState("error", "Something went wrong", message, loadInternships);
    els.state.setAttribute("role", "alert");
  }

  function createCard(item) {
    const card = document.createElement("article");
    card.className = "card";

    const title = document.createElement("h2");
    title.textContent = item.title;

    const company = document.createElement("p");
    company.className = "company";
    company.textContent = item.company;

    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = item.domain;

    const meta = document.createElement("ul");
    meta.className = "meta";
    [item.location, `${item.duration_months} month${item.duration_months === 1 ? "" : "s"}`]
      .forEach((value) => {
        const li = document.createElement("li");
        li.textContent = value;
        meta.appendChild(li);
      });

    const skills = document.createElement("ul");
    skills.className = "skills";
    skills.setAttribute("aria-label", "Skills");
    item.skills.forEach((skill) => {
      const li = document.createElement("li");
      li.textContent = skill;
      skills.appendChild(li);
    });

    const apply = document.createElement("button");
    apply.type = "button";
    apply.textContent = "Apply";
    apply.setAttribute("aria-label", `Apply for ${item.title} at ${item.company}`);
    apply.addEventListener("click", () => openDialog(item, apply));

    card.append(title, company, badge, meta, skills, apply);
    return card;
  }

  function render(payload) {
    setBusy(false);
    els.state.hidden = true;
    els.state.removeAttribute("role");
    els.results.replaceChildren();

    const { data, pagination } = payload;
    totalPages = pagination.totalPages || 1;

    if (data.length === 0) {
      if (pagination.total > 0 && page > totalPages) {
        page = totalPages;
        loadInternships();
        return;
      }
      els.status.textContent = "0 internships found";
      showState(
        "empty",
        "No internships found",
        "Try a different keyword or choose another domain."
      );
      return;
    }

    data.forEach((item) => els.results.appendChild(createCard(item)));
    els.status.textContent = `${pagination.total} internship${pagination.total === 1 ? "" : "s"} found`;
    els.pageInfo.textContent = `Page ${page} of ${totalPages}`;
    els.prev.disabled = page <= 1;
    els.next.disabled = page >= totalPages;
    els.pagination.hidden = totalPages <= 1;
  }

  async function loadInternships() {
    const token = ++loadToken;
    showLoading();

    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    const query = els.search.value.trim();
    if (query) params.set("search", query);
    if (els.domain.value) params.set("domain", els.domain.value);

    try {
      const payload = await getWithRetry(`/api/internships?${params}`);
      if (token === loadToken) render(payload);
    } catch (error) {
      if (token === loadToken) showFailure(error);
    }
  }

  async function loadDomains() {
    try {
      const payload = await getWithRetry("/api/domains");
      payload.data.forEach((name) => els.domain.add(new Option(name, name)));
    } catch (error) {
      // The domain filter is optional. The list still works without it.
    }
  }

  // ---------- Application form ----------

  function validateClient(data) {
    const errors = {};
    if (!NAME_PATTERN.test(data.full_name)) {
      errors.full_name = "Enter your full name (2 to 80 letters)";
    }
    if (data.email.length > 254 || !EMAIL_PATTERN.test(data.email)) {
      errors.email = "Enter a valid email address";
    }
    const digits = data.phone.replace(/\D/g, "");
    if (!PHONE_PATTERN.test(data.phone) || digits.length < 10 || digits.length > 15) {
      errors.phone = "Enter a valid phone number (10 to 15 digits)";
    }
    if (data.message.length > 500) {
      errors.message = "Message must be 500 characters or fewer";
    }
    if (!Number.isInteger(data.internship_id) || data.internship_id < 1) {
      errors.internship_id = "Choose a valid internship";
    }
    return errors;
  }

  function readForm() {
    return {
      internship_id: Number(els.internshipId.value),
      full_name: els.form.elements.full_name.value.trim().replace(/\s+/g, " "),
      email: els.form.elements.email.value.trim().toLowerCase(),
      phone: els.form.elements.phone.value.trim(),
      message: els.form.elements.message.value.trim(),
    };
  }

  function clearErrors() {
    els.alert.hidden = true;
    els.alert.className = "alert";
    fieldNames.forEach((name) => {
      document.getElementById(`${name}-error`).textContent = "";
      els.form.elements[name].removeAttribute("aria-invalid");
    });
  }

  function showFieldErrors(errors) {
    let firstInvalid = null;
    fieldNames.forEach((name) => {
      if (!errors[name]) return;
      document.getElementById(`${name}-error`).textContent = errors[name];
      els.form.elements[name].setAttribute("aria-invalid", "true");
      if (!firstInvalid) firstInvalid = els.form.elements[name];
    });
    if (errors.internship_id || errors.body) {
      showAlert(errors.internship_id || errors.body);
    }
    if (firstInvalid) firstInvalid.focus();
  }

  function showAlert(message, isSuccess) {
    els.alert.textContent = message;
    els.alert.className = isSuccess ? "alert success" : "alert";
    els.alert.hidden = false;
  }

  function setSubmitting(isSubmitting) {
    els.submit.disabled = isSubmitting;
    els.submit.textContent = isSubmitting ? "Submitting..." : "Submit application";
  }

  function openDialog(item, button) {
    openerButton = button;
    els.form.reset();
    clearErrors();
    setSubmitting(false);
    els.internshipId.value = String(item.id);
    els.subtitle.textContent = `${item.title} at ${item.company}`;
    els.dialog.showModal();
    els.form.elements.full_name.focus();
  }

  function handleSubmitError(error) {
    if (error.status === 400 && error.fields) {
      showFieldErrors(error.fields);
    } else if (error.status === 429) {
      const seconds = error.retryAfter ? ` Try again in ${error.retryAfter} seconds.` : "";
      showAlert(`Too many attempts.${seconds}`);
    } else if (error.network) {
      showAlert("Network problem. Your details are kept. Press Submit to try again.");
    } else {
      showAlert(error.message);
    }
  }

  els.form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearErrors();

    const data = readForm();
    const errors = validateClient(data);
    if (Object.keys(errors).length > 0) {
      showFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      await requestJson("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      showAlert("Application submitted. Thank you!", true);
      els.submit.disabled = true;
      setTimeout(() => els.dialog.close(), 1800);
    } catch (error) {
      handleSubmitError(error);
      setSubmitting(false);
    }
  });

  els.cancel.addEventListener("click", () => els.dialog.close());
  els.dialog.addEventListener("close", () => {
    if (openerButton) openerButton.focus();
  });

  // ---------- Filters and pagination ----------

  els.search.addEventListener("input", () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      page = 1;
      loadInternships();
    }, 300);
  });
  els.domain.addEventListener("change", () => {
    page = 1;
    loadInternships();
  });
  els.filterForm.addEventListener("submit", (event) => event.preventDefault());
  els.filterForm.addEventListener("reset", () => {
    setTimeout(() => {
      page = 1;
      loadInternships();
    }, 0);
  });
  els.prev.addEventListener("click", () => {
    if (page > 1) {
      page -= 1;
      loadInternships();
    }
  });
  els.next.addEventListener("click", () => {
    if (page < totalPages) {
      page += 1;
      loadInternships();
    }
  });

  loadDomains();
  loadInternships();
})();
