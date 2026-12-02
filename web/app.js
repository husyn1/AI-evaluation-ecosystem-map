const state = {
  rows: [],
  query: "",
  type: "",
  method: "",
  focus: "",
  coverage: "",
  country: "",
  openId: null,
};

const search = document.querySelector("#search");
const typeFilter = document.querySelector("#type-filter");
const methodFilter = document.querySelector("#method-filter");
const focusFilter = document.querySelector("#focus-filter");
const coverageFilter = document.querySelector("#coverage-filter");
const clearCountry = document.querySelector("#clear-country");
const status = document.querySelector("#status");
const mapContext = document.querySelector("#map-context");
const statShown = document.querySelector("#stat-shown");
const statCountries = document.querySelector("#stat-countries");
const statUnpinned = document.querySelector("#stat-unpinned");
const statDuplicates = document.querySelector("#stat-duplicates");
const list = document.querySelector("#list");
const dialog = document.querySelector("#profile");
const profileBody = document.querySelector("#profile-body");
const closeProfile = document.querySelector("#close-profile");

let map;
let pins;

function parts(value) {
  if (!value) return [];
  return value.split(",").map((part) => part.trim()).filter(Boolean);
}

function matches(row, useCountry) {
  if (state.query && !row.name.toLowerCase().includes(state.query)) return false;
  if (state.type && row.type !== state.type) return false;
  if (state.method && !parts(row.methods).includes(state.method)) return false;
  if (state.focus && !parts(row.focus).includes(state.focus)) return false;
  if (state.coverage && row.coverage !== state.coverage) return false;
  if (useCountry && state.country && row.country !== state.country) return false;
  return true;
}

function visibleRows() {
  return state.rows.filter((row) => matches(row, true));
}

function rowsForPins() {
  return state.rows.filter((row) => row.country && matches(row, true));
}

function addText(parent, tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  parent.appendChild(node);
  return node;
}

function addOptions(select, values) {
  values.forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  });
}

function sortedUnique(values) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function fillFilters() {
  addOptions(typeFilter, sortedUnique(state.rows.map((row) => row.type)));
  addOptions(methodFilter, sortedUnique(state.rows.flatMap((row) => parts(row.methods))));
  addOptions(focusFilter, sortedUnique(state.rows.flatMap((row) => parts(row.focus))));
  addOptions(coverageFilter, sortedUnique(state.rows.map((row) => row.coverage)));
}

function renderStatus(rows) {
  const bits = [`Showing ${rows.length} of ${state.rows.length}`];
  if (state.query) bits.push(`name has “${search.value.trim()}”`);
  if (state.country) bits.push(`headquarters in ${state.country}`);
  if (state.type) bits.push(state.type);
  if (state.method) bits.push(state.method);
  if (state.focus) bits.push(state.focus);
  if (state.coverage) bits.push(`coverage: ${state.coverage}`);
  status.textContent = bits.join(" · ");
  clearCountry.hidden = !state.country;
  mapContext.textContent = state.country
    ? `Headquarters in ${state.country}. Coverage stays on the profile.`
    : "A pin is the headquarters country. Coverage is on the profile.";

  const countries = new Set(rows.map((row) => row.country).filter(Boolean));
  statShown.textContent = String(rows.length);
  statCountries.textContent = String(countries.size);
  statUnpinned.textContent = String(rows.filter((row) => !row.country).length);
  statDuplicates.textContent = String(rows.filter((row) => row.possibleDuplicate).length);
}

function renderList(rows) {
  list.replaceChildren();
  if (rows.length === 0) {
    const item = document.createElement("li");
    item.className = "empty";
    item.textContent = "No organizations match.";
    list.appendChild(item);
    return;
  }

  rows.forEach((row) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    if (row.name === "Humane Intelligence") button.classList.add("humane");

    const top = document.createElement("span");
    top.className = "row-top";
    addText(top, "span", "name", row.name);
    const badges = document.createElement("span");
    badges.className = "badges";
    if (row.name === "Humane Intelligence") {
      addText(badges, "span", "pill project", "This project");
    }
    if (row.possibleDuplicate) {
      addText(badges, "span", "pill", "Possible duplicate");
    }
    if (badges.childElementCount) top.appendChild(badges);
    button.appendChild(top);

    const place = row.country || "No headquarters pin";
    const coverage = row.coverage || "Coverage not listed";
    addText(button, "span", "meta", `${row.type} · ${place} · Coverage: ${coverage}`);

    button.addEventListener("click", () => openProfile(row));
    item.appendChild(button);
    list.appendChild(item);
  });
}

function renderPins() {
  pins.clearLayers();
  const grouped = new Map();
  rowsForPins().forEach((row) => {
    if (!grouped.has(row.country)) grouped.set(row.country, []);
    grouped.get(row.country).push(row);
  });

  grouped.forEach((rows, country) => {
    const marker = L.marker([rows[0].latitude, rows[0].longitude]);
    const noun = rows.length === 1 ? "organization" : "organizations";
    marker.bindPopup(`${country}: ${rows.length} ${noun}`);
    marker.on("click", () => {
      state.country = country;
      render();
    });
    marker.addTo(pins);
  });

  if (grouped.size > 0) {
    const bounds = L.latLngBounds(
      [...grouped.values()].map((rows) => [rows[0].latitude, rows[0].longitude])
    );
    map.invalidateSize();
    map.fitBounds(bounds.pad(0.8), { maxZoom: 3, animate: false });
  }
}

function render() {
  const rows = visibleRows();
  renderStatus(rows);
  renderList(rows);
  renderPins();
  if (dialog.open && !rows.some((row) => row.id === state.openId)) {
    dialog.close();
  }
}

function addFact(parent, label, value) {
  if (!value) return;
  addText(parent, "dt", "", label);
  addText(parent, "dd", "", value);
}

function openProfile(row) {
  state.openId = row.id;
  profileBody.replaceChildren();
  const title = addText(profileBody, "h3", "", row.name);
  title.id = "profile-title";
  addText(profileBody, "p", "type-label", row.type);

  if (row.name === "Humane Intelligence") {
    addText(profileBody, "p", "flag", "Humane Intelligence. No headquarters pin, because that field is blank.");
  }
  if (row.possibleDuplicate) {
    addText(profileBody, "p", "flag", "Possible duplicate. This name appears more than once, and both rows are kept for review.");
  }
  if (row.gaps) {
    addText(profileBody, "p", "gap", row.gaps);
  }

  const facts = document.createElement("dl");
  addFact(facts, "Role", row.role);
  addFact(facts, "Evaluation methods", row.methods);
  addFact(facts, "Focus areas", row.focus);
  addFact(facts, "Geographic coverage", row.coverage);
  addFact(facts, "Headquarters", row.headquarters || "Not specified");
  profileBody.appendChild(facts);

  if (row.website && /^https?:\/\//.test(row.website)) {
    const link = document.createElement("a");
    link.href = row.website;
    link.textContent = row.website;
    link.target = "_blank";
    link.rel = "noopener";
    profileBody.appendChild(link);
  }

  if (!dialog.open) dialog.showModal();
  closeProfile.focus();
}

function startMap() {
  map = L.map("map", { scrollWheelZoom: true }).setView([30, 0], 2);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 6,
    attribution: "&copy; OpenStreetMap",
  }).addTo(map);
  pins = L.layerGroup().addTo(map);
}

search.addEventListener("input", () => {
  state.query = search.value.trim().toLowerCase();
  render();
});

typeFilter.addEventListener("change", () => {
  state.type = typeFilter.value;
  render();
});

methodFilter.addEventListener("change", () => {
  state.method = methodFilter.value;
  render();
});

focusFilter.addEventListener("change", () => {
  state.focus = focusFilter.value;
  render();
});

coverageFilter.addEventListener("change", () => {
  state.coverage = coverageFilter.value;
  render();
});

clearCountry.addEventListener("click", () => {
  state.country = "";
  render();
  typeFilter.focus();
});

closeProfile.addEventListener("click", () => dialog.close());

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && dialog.open) {
    event.preventDefault();
    dialog.close();
  }
});

startMap();

fetch("stakeholders.json")
  .then((response) => {
    if (!response.ok) throw new Error("Missing stakeholders.json. Run python3 prepare.py first.");
    return response.json();
  })
  .then((rows) => {
    state.rows = rows;
    fillFilters();
    render();
  })
  .catch((error) => {
    status.textContent = error.message;
  });
