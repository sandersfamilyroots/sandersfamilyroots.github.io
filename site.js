/* Sanders Family Roots — renders people index, person view, and line lists
   from data/people.json. Living people carry no dates or places in the data,
   so nothing private can be rendered. */
(function () {
  "use strict";

  var byId = {};
  var meta = null;
  var memorials = {};
  var service = {};

  function load() {
    var peopleP = fetch("data/people.json")
      .then(function (r) { return r.json(); });
    // Memorials are a hand-curated overlay (see MEMORIALS.md); if the file
    // is missing the site simply renders without them.
    var memorialsP = fetch("data/memorials.json")
      .then(function (r) { return r.json(); })
      .catch(function () { return {}; });
    // Military service views are a hand-curated overlay too
    // (data/service.json); missing file simply means no service views.
    var serviceP = fetch("data/service.json")
      .then(function (r) { return r.json(); })
      .catch(function () { return {}; });
    return Promise.all([peopleP, memorialsP, serviceP]).then(function (res) {
      var data = res[0];
      memorials = res[1] || {};
      service = res[2] || {};
      meta = data.meta;
      data.people.forEach(function (p) { byId[p.id] = p; });
      return data.people;
    });
  }

  function personLink(p) {
    return '<a href="person.html?id=' + encodeURIComponent(p.id) + '">' +
      escapeHtml(p.name) + "</a>";
  }

  function datesLine(p) {
    if (p.living) return '<span class="living-note">Living</span>';
    var b = p.birth_year || (p.birth_date ? p.birth_date : "?");
    var d = p.death_year || (p.death_date ? p.death_date : "");
    if (!b && !d) return "";
    return escapeHtml(String(b)) + (d ? "–" + escapeHtml(String(d)) : "");
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* ---------------- People index ---------------- */
  function renderPeople(people) {
    var box = document.getElementById("people-list");
    var input = document.getElementById("people-search");
    var count = document.getElementById("people-count");
    if (!box) return;

    function draw(list) {
      var html = "";
      var lastLetter = "";
      list.forEach(function (p) {
        var letter = (p.surname || p.name || "?").charAt(0).toUpperCase();
        if (letter !== lastLetter) {
          lastLetter = letter;
          html += '<h3 class="alpha-head">' + escapeHtml(letter) + "</h3>";
        }
        html += '<div class="person-row">' + personLink(p) +
          ' <span class="person-meta">' + datesLine(p) +
          (p.line ? ' · <span class="line-tag">' + escapeHtml(p.line.replace(" Sanders", "")) + " line</span>" : "") +
          "</span></div>";
      });
      box.innerHTML = html || "<p>No one matches that name yet.</p>";
      if (count) count.textContent = list.length + " of " + people.length + " people";
    }

    draw(people);
    if (input) {
      input.addEventListener("input", function () {
        var q = input.value.trim().toLowerCase();
        if (!q) { draw(people); return; }
        draw(people.filter(function (p) { return p.name.toLowerCase().indexOf(q) !== -1; }));
      });
      // Arriving via a #search anchor focuses the box.
      if (location.hash === "#search") input.focus();
    }
  }

  /* ---------------- Person view ---------------- */
  function relList(ids) {
    if (!ids || !ids.length) return '<p class="none">Not recorded.</p>';
    var items = ids.map(function (id) {
      var p = byId[id];
      if (!p) return "";
      return "<li>" + personLink(p) + ' <span class="person-meta">' + datesLine(p) + "</span></li>";
    }).filter(Boolean);
    return items.length ? "<ul class='rel-list'>" + items.join("") + "</ul>"
                        : '<p class="none">Not recorded.</p>';
  }

  /* Spouse list with the marriage line under each spouse's name.
     Marriage details render ONLY for a deceased person whose spouse is
     also deceased (the generator withholds them otherwise, emitting a
     bare "withheld" flag with no date or place). A living person's own
     page never shows a marriage line at all. */
  function spouseList(p) {
    if (!p.spouses || !p.spouses.length) return '<p class="none">Not recorded.</p>';
    var marrBySpouse = {};
    (p.marriages || []).forEach(function (m) { marrBySpouse[m.spouse] = m; });
    var items = p.spouses.map(function (id) {
      var s = byId[id];
      if (!s) return "";
      var html = "<li>" + personLink(s) + ' <span class="person-meta">' + datesLine(s) + "</span>";
      if (!p.living) {
        var m = marrBySpouse[id];
        if (m && m.withheld) {
          html += '<div class="marr-line">marriage details withheld — spouse living</div>';
        } else if (m && (m.date || m.place)) {
          html += '<div class="marr-line">m. ' +
            escapeHtml([m.date, m.place].filter(Boolean).join(" · ")) + "</div>";
        }
      }
      return html + "</li>";
    }).filter(Boolean);
    return items.length ? "<ul class='rel-list'>" + items.join("") + "</ul>"
                        : '<p class="none">Not recorded.</p>';
  }

  /* Sources box (deceased people only): source titles from the family
     file, grouped by fact, plus contributor credits under "Family". */
  function sourcesBox(p) {
    if (p.living || !p.sources) return "";
    var order = ["Born", "Married", "Died", "Buried", "Family"];
    var rows = order.filter(function (g) {
      return p.sources[g] && p.sources[g].length;
    }).map(function (g) {
      return "<dt>" + escapeHtml(g) + "</dt><dd>" +
        p.sources[g].map(escapeHtml).join("<br>") + "</dd>";
    });
    if (!rows.length) return "";
    return '<div class="sources"><h3>Sources</h3><dl class="facts">' +
      rows.join("") + "</dl></div>";
  }

  /* Contributor credit on a living person's page: the ONLY addition the
     new format makes there — a name and a date, no facts. */
  function sharedByLine(p) {
    if (!p.living || !p.shared_by || !p.shared_by.length) return "";
    var credits = p.shared_by.map(function (c) {
      return escapeHtml(c.name) + " · family group sheet" +
        (c.date ? ", " + escapeHtml(c.date) : "");
    });
    return '<p class="shared-by"><strong>Shared by</strong> ' +
      credits.join("; ") + "</p>";
  }

  function renderPerson() {
    var box = document.getElementById("person-view");
    if (!box) return;
    var id = new URLSearchParams(location.search).get("id");
    var p = id && byId[id];
    if (!p) {
      box.innerHTML = "<h2>Person not found</h2><p>That link doesn't match anyone in the tree. " +
        'Try the <a href="people.html">People index</a>.</p>';
      return;
    }
    // Military-only view, as the They Served roster links open it:
    // person.html?id=...&view=service, for a person with service data.
    if (new URLSearchParams(location.search).get("view") === "service" &&
        !p.living && service[p.id]) {
      renderServiceView(p, service[p.id]);
      return;
    }
    document.title = p.name + " — Sanders Family Roots";
    var html = "<h2>" + escapeHtml(p.name) + "</h2>";
    if (p.line) {
      html += '<p><span class="line-badge">' + escapeHtml(p.line) +
        (p.line === "Founders" || p.line === "Connected family" ? "" : " line") + "</span></p>";
    }
    if (p.living) {
      html += '<p class="living-note">Living — dates and details are kept private.</p>';
    } else {
      html += '<dl class="facts">';
      if (p.birth_date || p.birth_place)
        html += "<dt>Born</dt><dd>" + escapeHtml([p.birth_date, p.birth_place].filter(Boolean).join(" · ")) + "</dd>";
      if (p.death_date || p.death_place)
        html += "<dt>Died</dt><dd>" + escapeHtml([p.death_date, p.death_place].filter(Boolean).join(" · ")) + "</dd>";
      if (p.burial_date || p.burial_place)
        html += "<dt>Buried</dt><dd>" + escapeHtml([p.burial_date, p.burial_place].filter(Boolean).join(" · ")) + "</dd>";
      html += "</dl>";
    }
    html += memorialSection(p);
    if (!p.living && service[p.id]) {
      html += '<p class="lines-intro"><a href="person.html?id=' + encodeURIComponent(p.id) +
        '&view=service">They Served &middot; See ' + (p.sex === "F" ? "her" : "his") +
        ' military service view &rarr;</a></p>';
    }
    html += storySection(p);
    html += lifePlacesSection(p);
    html += chartsSection(p);
    html += "<h3>Parents</h3>" + relList([p.father, p.mother].filter(Boolean));
    html += "<h3>" + (p.spouses && p.spouses.length > 1 ? "Spouses" : "Spouse") + "</h3>" + spouseList(p);
    html += "<h3>Children</h3>" + relList(p.children);
    html += stillLookingSection(p);
    html += sourcesBox(p);
    html += sharedByLine(p);
    html += '<p class="back-links"><a href="people.html">&larr; Everyone in the tree</a> · ' +
      '<a href="lines.html">The five lines</a></p>';
    box.innerHTML = html;
    initLifeMap(p);
    var exBtn = document.getElementById("expand-all");
    var coBtn = document.getElementById("collapse-all");
    if (exBtn) exBtn.addEventListener("click", function () {
      box.querySelectorAll("details").forEach(function (d) { d.open = true; });
    });
    if (coBtn) coBtn.addEventListener("click", function () {
      box.querySelectorAll("details").forEach(function (d) { d.open = false; });
    });
    if (location.hash) {
      var anchor = document.querySelector(location.hash);
      if (anchor) anchor.scrollIntoView();
    }
  }

  /* ---------------- Story, life places, charts ----------------
     Added 28 Dec 2026 (Sam's rebuild): every deceased person's page
     carries a story (written, from stories/<id>.md, or generated from
     entered facts), a life-in-places panel with map and timeline, and
     charts (pedigree + descendants). The generator emits NONE of this
     for living people, so a living page renders none of it. */

  function storySection(p) {
    if (p.living || !p.story) return "";
    var title = p.sex === "F" ? "Her Story" : p.sex === "M" ? "His Story" : "Their Story";
    var html = '<section class="story" id="story"><h3>' + title + "</h3>";
    p.story.paras.forEach(function (para) {
      html += "<p>" + para + "</p>";
    });
    if (p.story.kind === "generated") {
      html += '<p class="story-note">This story is drawn from the records ' +
        "gathered so far, and will grow as the research does.</p>";
    }
    return html + "</section>";
  }

  function stillLookingSection(p) {
    if (p.living || !p.still_looking || !p.still_looking.length) return "";
    var html = '<section class="still-looking"><h3>What We Know — and What ' +
      "We&rsquo;re Still Looking For</h3><ul>";
    p.still_looking.forEach(function (item) {
      html += "<li>" + item + "</li>";
    });
    return html + "</ul></section>";
  }

  function placeLink(key, name) {
    if (!key) return escapeHtml(name || "");
    return '<a href="place.html?key=' + encodeURIComponent(key) + '">' +
      escapeHtml(name || "") + "</a>";
  }

  function lifePlacesSection(p) {
    if (p.living || !p.life_events || !p.life_events.length) return "";
    var title = p.sex === "F" ? "Her Life in Places" : p.sex === "M" ? "His Life in Places" : "A Life in Places";
    var html = '<section id="places"><h3>' + title + "</h3>";
    var pinned = (p.life_places || []).filter(function (pl) { return pl.lat != null; });
    if (pinned.length) {
      html += '<div id="life-map" class="map-panel"></div>' +
        '<p class="map-cap">The places of ' + (p.sex === "F" ? "her" : p.sex === "M" ? "his" : "their") +
        " life, pinned in order. Each place name below opens that place&rsquo;s own page.</p>";
    }
    html += '<table class="life-timeline">';
    p.life_events.forEach(function (e) {
      var when = e.year || (e.date ? escapeHtml(e.date) : "");
      var what = escapeHtml(e.kind);
      if (e.kind === "Married" && e.spouse && byId[e.spouse]) {
        what += " — to " + personLink(byId[e.spouse]);
      }
      var where = e.place ? placeLink(e.key, e.place) : "";
      var detail = e.detail ? " · " + escapeHtml(e.detail) : "";
      var dateBit = e.date && e.year && String(e.date) !== String(e.year)
        ? ' <span class="person-meta">' + escapeHtml(e.date) + "</span>" : "";
      html += "<tr><td class='yr'>" + when + "</td><td>" + what +
        (where ? " · " + where : "") + detail + dateBit + "</td></tr>";
    });
    return html + "</table></section>";
  }

  function initLifeMap(p) {
    if (!window.L || p.living || !p.life_places) return;
    var pts = p.life_places.filter(function (pl) { return pl.lat != null; });
    var el = document.getElementById("life-map");
    if (!el || !pts.length) return;
    var map = L.map(el);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors", maxZoom: 18
    }).addTo(map);
    var latlngs = [];
    pts.forEach(function (pl, i) {
      var ll = [pl.lat, pl.lng];
      latlngs.push(ll);
      var icon = L.divIcon({ className: "life-pin",
        html: "<span>" + (i + 1) + "</span>", iconSize: [24, 24] });
      L.marker(ll, { icon: icon }).addTo(map)
        .bindPopup("<strong>" + (i + 1) + ". " + escapeHtml(pl.name) + "</strong><br>" +
          '<a href="place.html?key=' + encodeURIComponent(pl.key) + '">Open this place</a>');
    });
    if (latlngs.length > 1) {
      L.polyline(latlngs, { color: "#7a4a21", weight: 2, dashArray: "5,6" }).addTo(map);
      map.fitBounds(L.latLngBounds(latlngs).pad(0.15));
    } else {
      map.setView(latlngs[0], 9);
    }
  }

  function pedBox(person) {
    if (!person) return '<div class="box unknown">Not yet known</div>';
    var html = '<div class="box"><span class="who">' + personLink(person) + "</span>";
    if (!person.living) {
      var b = [person.birth_date, person.birth_place].filter(Boolean).join(" · ");
      var d = [person.death_date, person.death_place].filter(Boolean).join(" · ");
      if (b) html += '<br><span class="yrs">b. ' + escapeHtml(b) + "</span>";
      if (d) html += '<br><span class="yrs">d. ' + escapeHtml(d) + "</span>";
    }
    return html + "</div>";
  }

  function pedigreeHtml(p) {
    var anc = function (id) { return id ? byId[id] : null; };
    var father = anc(p.father), mother = anc(p.mother);
    var gen2 = [father && father.father, father && father.mother,
                mother && mother.father, mother && mother.mother]
               .map(function (id) { return anc(id); });
    var gen3 = [];
    gen2.forEach(function (gp) {
      gen3.push(gp ? anc(gp.father) : null, gp ? anc(gp.mother) : null);
    });
    var col = function (people) {
      return '<div class="col">' + people.map(pedBox).join("") + "</div>";
    };
    return '<div class="ped">' + col([p]) + '<div class="arrow">&rarr;</div>' +
      col([father, mother]) + '<div class="arrow">&rarr;</div>' +
      col(gen2) + '<div class="arrow">&rarr;</div>' + col(gen3) + "</div>";
  }

  var descSetMemo = {};
  function descendantSet(id, guard) {
    if (descSetMemo[id]) return descSetMemo[id];
    var out = {};
    (byId[id].children || []).forEach(function (c) {
      if (guard[c]) return;
      guard[c] = true;
      out[c] = true;
      var sub = descendantSet(c, guard);
      Object.keys(sub).forEach(function (k) { out[k] = true; });
    });
    descSetMemo[id] = out;
    return out;
  }
  function descCount(id) {
    return Object.keys(descendantSet(id, {})).length;
  }

  function descNode(id, depth, path) {
    var person = byId[id];
    if (!person) return "";
    var label = personLink(person) + ' <span class="person-meta">' + datesLine(person) + "</span>";
    var kids = (person.children || []).filter(function (c) { return byId[c] && !path[c]; });
    if (!kids.length) return "<li>" + label + "</li>";
    var n = descCount(id);
    var groups = [];
    var byOther = {};
    kids.forEach(function (c) {
      var child = byId[c];
      var other = child.father === id ? child.mother : child.father;
      var gk = other || "__none__";
      if (!byOther[gk]) { byOther[gk] = []; groups.push(gk); }
      byOther[gk].push(c);
    });
    groups.sort(function (a, b) {
      var ia = person.spouses.indexOf(a), ib = person.spouses.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    var inner = "";
    groups.forEach(function (gk) {
      var items = byOther[gk].map(function (c) {
        var np = Object.assign({}, path); np[c] = true;
        return descNode(c, depth + 1, np);
      }).join("");
      if (groups.length > 1 || gk !== "__none__") {
        var spouse = byId[gk];
        inner += '<li class="group"><span class="spouse">m. ' +
          (spouse ? personLink(spouse) + ' <span class="person-meta">' + datesLine(spouse) + "</span>"
                  : "Unknown spouse") +
          '</span><ul class="tree">' + items + "</ul></li>";
      } else {
        inner += items;
      }
    });
    return "<li><details" + (depth < 2 ? " open" : "") + "><summary>" + label +
      ' <span class="dcount">— ' + n + " descendant" + (n === 1 ? "" : "s") +
      '</span></summary><ul class="tree">' + inner + "</ul></details></li>";
  }

  function chartsSection(p) {
    if (p.living) return "";
    descSetMemo = {};
    var html = '<section id="charts"><h3>Charts</h3><h4 class="chart-head">Pedigree</h4>' +
      pedigreeHtml(p);
    var total = p.desc_count || 0;
    html += '<h4 class="chart-head">Descendants — ' + total + " in " +
      (p.desc_gens || 0) + " generations</h4>";
    if (total > 0) {
      html += '<div class="controls">' +
        '<button type="button" id="expand-all">Expand all</button>' +
        '<button type="button" id="collapse-all">Collapse all</button></div>';
      var path = {}; path[p.id] = true;
      var groups = "";
      // Root's own children, grouped under each marriage like every node.
      var rootKids = (p.children || []).filter(function (c) { return byId[c]; });
      var byOther = {}, order = [];
      rootKids.forEach(function (c) {
        var child = byId[c];
        var other = child.father === p.id ? child.mother : child.father;
        var gk = other || "__none__";
        if (!byOther[gk]) { byOther[gk] = []; order.push(gk); }
        byOther[gk].push(c);
      });
      order.sort(function (a, b) {
        var ia = p.spouses.indexOf(a), ib = p.spouses.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });
      order.forEach(function (gk) {
        var items = byOther[gk].map(function (c) {
          var np = Object.assign({}, path); np[c] = true;
          return descNode(c, 1, np);
        }).join("");
        var spouse = byId[gk];
        if (spouse) {
          groups += '<li class="group"><span class="spouse">m. ' + personLink(spouse) +
            ' <span class="person-meta">' + datesLine(spouse) + "</span></span>" +
            '<ul class="tree">' + items + "</ul></li>";
        } else {
          groups += items;
        }
      });
      html += '<p style="margin:0.2rem 0 0.6rem">' + personLink(p) +
        ' <span class="person-meta">' + datesLine(p) + "</span>" +
        ' <span class="dcount">— ' + total + " descendants</span></p>" +
        '<ul class="tree">' + groups + "</ul>" +
        '<p class="footnote">Children are grouped under each marriage, so it is ' +
        "always clear which spouse a line descends through. Living family " +
        "members are shown by name only.</p>";
    } else {
      html += '<p class="none">No descendants are recorded in the tree.</p>';
    }
    return html + "</section>";
  }

  /* ---------------- Places pages ---------------- */
  var placesData = null;
  function loadPlaces() {
    if (placesData) return Promise.resolve(placesData);
    return fetch("data/places.json").then(function (r) { return r.json(); })
      .then(function (d) { placesData = d; return d; });
  }

  function initPlacesMap(el, points) {
    if (!window.L || !el || !points.length) return;
    var map = L.map(el);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors", maxZoom: 18
    }).addTo(map);
    var latlngs = [];
    points.forEach(function (pt) {
      var ll = [pt.lat, pt.lng];
      latlngs.push(ll);
      L.marker(ll).addTo(map).bindPopup(
        "<strong>" + escapeHtml(pt.name) + "</strong><br>" + pt.total +
        ' events<br><a href="place.html?key=' + encodeURIComponent(pt.key) +
        '">Open this place</a>');
    });
    if (latlngs.length > 1) map.fitBounds(L.latLngBounds(latlngs).pad(0.1));
    else map.setView(latlngs[0], 9);
  }

  function renderPlacesIndex() {
    var box = document.getElementById("places-view");
    if (!box) return;
    load().then(function () { return loadPlaces(); }).then(function (data) {
      document.title = "Places — Sanders Family Roots";
      var places = data.places;
      var html = "<h2>The Places of Our Story</h2>" +
        '<p class="lines-intro">Every place in the family records — where our ' +
        "people were born, married, lived, died, and are buried. " +
        places.length + " places in all. Living relatives never appear here.</p>";
      var top = places.filter(function (pl) {
        return pl.tier !== "state" && pl.lat != null;
      }).sort(function (a, b) { return b.total - a.total; }).slice(0, 18);
      html += '<div id="places-map" class="map-panel"></div>';
      var heavy = places.filter(function (pl) { return pl.tier !== "state"; })
        .sort(function (a, b) { return b.total - a.total; }).slice(0, 15);
      html += "<h3>The Family&rsquo;s Heaviest Ground</h3><ul class='rel-list'>";
      heavy.forEach(function (pl) {
        html += "<li>" + placeLink(pl.key, pl.name) +
          ' <span class="person-meta">' + pl.total + " events</span></li>";
      });
      html += "</ul><h3>All Places, by State</h3>";
      var byState = {};
      places.forEach(function (pl) { (byState[pl.state] = byState[pl.state] || []).push(pl); });
      Object.keys(byState).sort().forEach(function (state) {
        var list = byState[state].slice().sort(function (a, b) {
          return a.name.localeCompare(b.name);
        });
        html += "<h4 class='chart-head'>" + escapeHtml(state) + "</h4><ul class='rel-list'>";
        list.forEach(function (pl) {
          html += "<li>" + placeLink(pl.key, pl.name) +
            ' <span class="person-meta">' + pl.total + " events" +
            (pl.tier === "state" ? " · state-level records" : "") + "</span></li>";
        });
        html += "</ul>";
      });
      box.innerHTML = html;
      initPlacesMap(document.getElementById("places-map"), top);
    }).catch(function () {
      box.innerHTML = "<p>The places data could not be loaded. Please try again in a moment.</p>";
    });
  }

  function renderPlace() {
    var box = document.getElementById("place-view");
    if (!box) return;
    var key = new URLSearchParams(location.search).get("key");
    load().then(function () { return loadPlaces(); }).then(function (data) {
      var pl = null;
      data.places.forEach(function (x) { if (x.key === key) pl = x; });
      if (!pl) {
        box.innerHTML = "<h2>Place not found</h2><p>That link doesn't match a place in the family records. " +
          'Try the <a href="places.html">Places index</a>.</p>';
        return;
      }
      document.title = pl.name + " — Sanders Family Roots";
      var byKey = {};
      data.places.forEach(function (x) { byKey[x.key] = x; });
      var html = "<h2>" + escapeHtml(pl.name) + "</h2>";
      var sub = [];
      if (pl.tier === "locality" && pl.county_key && byKey[pl.county_key])
        sub.push('Part of ' + placeLink(pl.county_key, byKey[pl.county_key].name));
      if (pl.tier === "county")
        sub.push("A county page — its communities are listed below");
      if (pl.tier === "state")
        sub.push("Records that name the state only, with no town or county");
      if (sub.length) html += '<p class="lines-intro">' + sub.join(" · ") + "</p>";
      html += '<div class="stats">';
      [["Events recorded", pl.total], ["Born here", pl.counts.born],
       ["Married here", pl.counts.married], ["Died here", pl.counts.died],
       ["Buried here", pl.counts.buried], ["Lived or counted here", pl.counts.lived]
      ].forEach(function (pair) {
        html += '<div class="stat"><span class="stat-number">' + pair[1] +
          '</span><span class="stat-label">' + pair[0] + "</span></div>";
      });
      html += "</div>";
      if (pl.lat != null) html += '<div id="place-map" class="map-panel"></div>';
      if (pl.communities && pl.communities.length) {
        html += "<h3>Communities in this county</h3><ul class='rel-list'>";
        pl.communities.forEach(function (c) {
          html += "<li>" + placeLink(c.key, c.name) +
            ' <span class="person-meta">' + c.total + " events</span></li>";
        });
        html += "</ul>";
      }
      var personRef = function (id, name, date) {
        var person = byId[id];
        var link = person ? personLink(person) : escapeHtml(name);
        return "<li>" + link + (date ? ' <span class="person-meta">' +
          escapeHtml(date) + "</span>" : "") + "</li>";
      };
      var group = function (title, entries, render) {
        if (!entries || !entries.length) return "";
        var out = "<h3>" + title + " (" + entries.length + ")</h3><ul class='rel-list'>";
        entries.forEach(function (e) { out += render(e); });
        return out + "</ul>";
      };
      html += group("Born here", pl.events.born, function (e) {
        return personRef(e.id, e.name, e.date);
      });
      html += group("Married here", pl.events.married, function (e) {
        var a = byId[e.a] ? personLink(byId[e.a]) : escapeHtml(e.a_name);
        var b = byId[e.b] ? personLink(byId[e.b]) : escapeHtml(e.b_name);
        return "<li>" + a + " &amp; " + b + (e.date ?
          ' <span class="person-meta">' + escapeHtml(e.date) + "</span>" : "") + "</li>";
      });
      html += group("Died here", pl.events.died, function (e) {
        return personRef(e.id, e.name, e.date);
      });
      html += group("Buried here", pl.events.buried, function (e) {
        var li = personRef(e.id, e.name, e.date);
        if (e.detail) li = li.replace("</li>",
          ' <span class="person-meta">· ' + escapeHtml(e.detail) + "</span></li>");
        return li;
      });
      html += group("Lived or counted here", pl.events.lived, function (e) {
        return personRef(e.id, e.name, e.date);
      });
      html += '<p class="back-links"><a href="places.html">&larr; All places</a> · ' +
        '<a href="people.html">Everyone in the tree</a></p>';
      box.innerHTML = html;
      if (pl.lat != null)
        initPlacesMap(document.getElementById("place-map"),
                      [{ key: pl.key, name: pl.name, total: pl.total,
                         lat: pl.lat, lng: pl.lng }]);
    }).catch(function () {
      box.innerHTML = "<p>The places data could not be loaded. Please try again in a moment.</p>";
    });
  }

  /* ---------------- Military service view ----------------
     Data comes from data/service.json (curated by hand, like the
     memorials overlay). HARD RULE: only ever rendered for a person
     who is NOT flagged living in people.json. Shows service only —
     summary, military records, documents note — with everything
     else left on the full page, which it links back to. */
  function renderServiceView(p, s) {
    var box = document.getElementById("person-view");
    if (!box) return;
    document.title = p.name + ", military service view — Sanders Family Roots";
    var fullUrl = "person.html?id=" + encodeURIComponent(p.id);
    var html = '<p class="lines-intro"><a href="they-served.html">They Served</a> &middot; ' +
      'Military service view &middot; <a href="' + fullUrl + '">See ' +
      (p.sex === "F" ? "her" : "his") + ' full page &rarr;</a></p>';
    html += "<h2>" + escapeHtml(p.name) + "</h2>";
    if (s.dates_line)
      html += '<p class="line-dates">' + escapeHtml(s.dates_line) + "</p>";
    html += '<div class="line-cards"><article class="line-card"><h3>Service summary</h3><p>';
    if (s.summary_lead) html += "<strong>" + escapeHtml(s.summary_lead) + "</strong> ";
    html += escapeHtml(s.summary || "") + "</p></article></div>";
    if (s.records && s.records.length) {
      html += "<h3>Military records</h3><ul class='finds'>";
      s.records.forEach(function (r) {
        html += "<li>";
        if (r.url)
          html += '<a href="' + escapeHtml(r.url) + '">' + escapeHtml(r.text) + "</a>";
        else if (r.lead)
          html += "<strong>" + escapeHtml(r.lead) + "</strong>";
        if (r.note) html += " &mdash; " + escapeHtml(r.note);
        html += "</li>";
      });
      html += "</ul>";
    }
    if (s.documents_before || s.documents_after) {
      html += "<h3>Documents &amp; photos</h3>" +
        '<p class="lines-intro">' + escapeHtml(s.documents_before || "") +
        '<a href="' + fullUrl + '">full page</a>' +
        escapeHtml(s.documents_after || "") + "</p>";
    }
    box.innerHTML = html;
  }

  /* ---------------- Memorials ----------------
     Data comes from data/memorials.json (curated by hand — see
     MEMORIALS.md). HARD RULE: a memorial is only ever rendered for a
     person who is NOT flagged living in people.json. */
  function memorialSection(p) {
    if (p.living) return "";
    var m = memorials[p.id];
    if (!m || (!m.photo && !(m.obituary && m.obituary.text))) return "";
    var html = '<div class="memorial"><h3>Memorial</h3>';
    if (m.photo) {
      html += '<figure class="memorial-photo"><img src="' + escapeHtml(m.photo) +
        '" alt="Headstone of ' + escapeHtml(p.name) + '">';
      if (m.photo_caption)
        html += "<figcaption>" + escapeHtml(m.photo_caption) + "</figcaption>";
      html += "</figure>";
    }
    if (m.obituary && m.obituary.text) {
      html += '<div class="obituary">';
      if (m.obituary.source)
        html += '<p class="obituary-source">Obituary — ' + escapeHtml(m.obituary.source) + "</p>";
      m.obituary.text.split(/\n\s*\n/).forEach(function (para) {
        html += "<p>" + escapeHtml(para.trim()) + "</p>";
      });
      html += "</div>";
    }
    return html + "</div>";
  }

  function renderMemorials() {
    var box = document.getElementById("memorials-list");
    var input = document.getElementById("memorial-search");
    var count = document.getElementById("memorial-count");
    if (!box) return;
    var entries = Object.keys(memorials).map(function (id) {
      return { p: byId[id], m: memorials[id] };
    }).filter(function (e) {
      return e.p && !e.p.living &&
        (e.m.photo || (e.m.obituary && e.m.obituary.text));
    });
    entries.sort(function (a, b) {
      var da = a.p.death_year || 0;
      var db = b.p.death_year || 0;
      if (da !== db) return da - db;
      return a.p.name.localeCompare(b.p.name);
    });
    if (!entries.length) {
      box.innerHTML = "<p>No memorials have been added yet.</p>";
      if (count) count.textContent = "";
      return;
    }

    function draw(list) {
      if (count) count.textContent = list.length + " of " + entries.length + " memorials";
      if (!list.length) {
        box.innerHTML = "<p>No one matches that search yet.</p>";
        return;
      }
      var html = '<div class="memorial-cards">';
      list.forEach(function (e) {
        var p = e.p;
        var m = e.m;
        var has = [];
        if (m.photo) has.push("Headstone photo");
        if (m.obituary && m.obituary.text) has.push("Obituary");
        html += '<a class="memorial-card" href="person.html?id=' + encodeURIComponent(p.id) + '">';
        if (m.photo)
          html += '<img src="' + escapeHtml(m.photo) + '" alt="Headstone of ' + escapeHtml(p.name) + '">';
        html += '<span class="memorial-card-name">' + escapeHtml(p.name) + "</span>";
        html += '<span class="memorial-card-dates">' + datesLine(p) + "</span>";
        if (p.burial_place)
          html += '<span class="memorial-card-burial">' + escapeHtml(p.burial_place) + "</span>";
        if (has.length)
          html += '<span class="memorial-card-has">' + has.join(" · ") + "</span>";
        html += "</a>";
      });
      box.innerHTML = html + "</div>";
    }

    draw(entries);
    if (input) {
      input.addEventListener("input", function () {
        var q = input.value.trim().toLowerCase();
        if (!q) { draw(entries); return; }
        draw(entries.filter(function (e) {
          var p = e.p;
          var hay = [p.name, p.burial_place || "", p.birth_year || "", p.death_year || ""]
            .join(" ").toLowerCase();
          return hay.indexOf(q) !== -1;
        }));
      });
      if (location.hash === "#search") input.focus();
    }
  }

  /* ---------------- Lines page ---------------- */
  function descendantsByGeneration(headId, memberIds) {
    // Breadth-first from the line head; generation 1 is the head.
    var gens = {};
    var seen = {};
    var frontier = [headId];
    var g = 1;
    while (frontier.length) {
      var next = [];
      frontier.forEach(function (id) {
        if (seen[id] || !memberIds[id]) return;
        seen[id] = true;
        (gens[g] = gens[g] || []).push(byId[id]);
        (byId[id].children || []).forEach(function (c) { next.push(c); });
      });
      frontier = next;
      g++;
    }
    // Include spouses who carry this line but aren't blood descendants,
    // listed with the generation of their spouse where possible.
    return gens;
  }

  function renderLines(people) {
    if (!document.getElementById("lines-view") || !meta) return;
    meta.lines.forEach(function (line) {
      var section = document.getElementById(line.anchor);
      if (!section) return;
      var members = people.filter(function (p) {
        return p.lines && p.lines.indexOf(line.name) !== -1;
      });
      var memberIds = {};
      members.forEach(function (p) { memberIds[p.id] = true; });
      var gens = descendantsByGeneration(line.head_id, memberIds);
      var html = "";
      Object.keys(gens).sort(function (a, b) { return a - b; }).forEach(function (g) {
        html += '<h4>Generation ' + g + "</h4><ul class='rel-list'>";
        gens[g].slice().sort(function (a, b) { return a.name.localeCompare(b.name); })
          .forEach(function (p) {
            html += "<li>" + personLink(p) + ' <span class="person-meta">' + datesLine(p) + "</span></li>";
          });
        html += "</ul>";
      });
      // Members attached by marriage rather than descent.
      var inGens = {};
      Object.keys(gens).forEach(function (g) { gens[g].forEach(function (p) { inGens[p.id] = true; }); });
      var marriedIn = members.filter(function (p) { return !inGens[p.id]; });
      if (marriedIn.length) {
        html += "<h4>Married into this line</h4><ul class='rel-list'>";
        marriedIn.sort(function (a, b) { return a.name.localeCompare(b.name); })
          .forEach(function (p) {
            html += "<li>" + personLink(p) + ' <span class="person-meta">' + datesLine(p) + "</span></li>";
          });
        html += "</ul>";
      }
      var target = section.querySelector(".line-members");
      if (target) target.innerHTML = html || "<p>No members recorded yet.</p>";
      var countEl = section.querySelector(".line-count");
      if (countEl) countEl.textContent = members.length + " people in this line";
      var head = byId[line.head_id];
      if (head) {
        var chartLink = document.createElement("p");
        chartLink.className = "lines-intro";
        chartLink.innerHTML = '<a href="person.html?id=' +
          encodeURIComponent(head.id) + '#charts">View descendants — ' +
          escapeHtml(head.name) + "&rsquo;s chart &rarr;</a>";
        section.appendChild(chartLink);
      }
    });
  }

  load().then(function (people) {
    renderPeople(people);
    renderPerson();
    renderMemorials();
    renderLines(people);
    renderPlacesIndex();
    renderPlace();
  }).catch(function () {
    ["people-list", "person-view", "lines-view", "memorials-list",
     "places-view", "place-view"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.innerHTML = "<p>The family data could not be loaded. Please try again in a moment.</p>";
    });
  });
})();
