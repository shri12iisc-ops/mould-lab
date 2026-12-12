/* MouldLab - material, machine and blend-pair database.
   HONESTY NOTE: values are family-typical numbers compiled from the textbooks/handbooks listed in refs.js
   (not copied from individual supplier datasheets). Each record carries `conf` ("typical" = textbook range,
   "estimated" = engineering estimate) and `refs`. Treat them as starting points; override with your own
   measured data (Data tab) before using results for design decisions. */
(function () {
  const IM = (globalThis.IM = globalThis.IM || {});
  const M = (IM.materials = []);
  const R = ["osswald", "rosato", "brandrup", "vankrevelen"];

  // ---------- thermoplastics ----------
  // rs: solid density g/cc @23C; rm: melt density g/cc @ Tpm; Tm/Tg/Tnf/Tej/Tdeg in C; cp J/kgK (melt); k W/mK (melt)
  // rheo: Cross model with Arrhenius zero-shear viscosity: eta0 [Pa.s] at Tref [C], Ea [kJ/mol], n, tau [Pa]
  function tp(id, name, fam, o) {
    const m = Object.assign({ id, name, fam, cls: "thermoplastic", amorph: false, Hf: 0, Xc: 0, dry: null, hygro: false,
      Tm: null, refs: R, conf: "typical", rheoConf: "estimated (family-typical rheology, calibrate with your own viscosity data)", tres: 10, uts: null, ys: null }, o);
    m.Tpm = (m.Tp[0] + m.Tp[1]) / 2;
    M.push(m);
  }
  tp("ldpe", "LDPE (injection grade)", "PE", { rs: 0.92, rm: 0.76, Tm: 110, Tg: -120, Tp: [160, 240], Tmo: [20, 50], Tej: 70, Tdeg: 300, Tnf: 95, cp: 2700, k: 0.25, Hf: 293, Xc: 0.45,
    rheo: { eta0: 3000, Tref: 190, Ea: 55, n: 0.3, tau: 2e4 }, gmax: 1e5, sh: [1.5, 5.0], E: [0.15, 0.3], ys: [8, 12], uts: [8, 20], eb: [200, 600], delta: 16.4, Mw: 1.5e5 });
  tp("lldpe", "LLDPE (injection grade)", "PE", { rs: 0.92, rm: 0.76, Tm: 120, Tg: -120, Tp: [180, 250], Tmo: [20, 50], Tej: 75, Tdeg: 300, Tnf: 105, cp: 2700, k: 0.25, Hf: 293, Xc: 0.45,
    rheo: { eta0: 2500, Tref: 190, Ea: 35, n: 0.35, tau: 3e4 }, gmax: 1e5, sh: [1.5, 4.5], E: [0.2, 0.4], ys: [9, 14], uts: [15, 30], eb: [300, 900], delta: 16.4, Mw: 1.2e5 });
  tp("hdpe", "HDPE (injection grade)", "PE", { rs: 0.955, rm: 0.76, Tm: 130, Tg: -120, Tp: [180, 260], Tmo: [20, 60], Tej: 85, Tdeg: 300, Tnf: 118, cp: 2600, k: 0.25, Hf: 293, Xc: 0.65,
    rheo: { eta0: 2000, Tref: 210, Ea: 28, n: 0.35, tau: 3e4 }, gmax: 1e5, sh: [1.5, 4.0], E: [0.8, 1.3], ys: [22, 31], uts: [22, 35], eb: [100, 1000], delta: 16.4, Mw: 1.2e5 });
  tp("uhmwpe", "UHMWPE (standard, Mw 3-6 million)", "PE", { rs: 0.935, rm: 0.75, Tm: 135, Tg: -120, Tp: [200, 280], Tmo: [40, 90], Tej: 80, Tdeg: 300, Tnf: 125, cp: 2600, k: 0.25, Hf: 293, Xc: 0.55,
    rheo: { eta0: 5e7, Tref: 220, Ea: 30, n: 0.15, tau: 1e6 }, gmax: 1e4, sh: [2.0, 4.0], E: [0.5, 0.8], ys: [19, 23], uts: [35, 48], eb: [250, 450], delta: 16.4, Mw: 3e6, notInjectable: true, tres: 20,
    note: "Standard UHMWPE does not flow enough for conventional injection moulding (melt viscosity ~1e7+ Pa.s). It is normally ram-extruded or compression moulded. Injection attempts use low-Mw/low-viscosity grades, blends with HDPE, very high melt temperature or ram injection." });
  tp("uhmwpe-med", "UHMWPE medical (ASTM F648 / ISO 5834 class)", "PE", { rs: 0.935, rm: 0.75, Tm: 135, Tg: -120, Tp: [200, 280], Tmo: [40, 90], Tej: 80, Tdeg: 300, Tnf: 125, cp: 2600, k: 0.25, Hf: 293, Xc: 0.55,
    rheo: { eta0: 5e7, Tref: 220, Ea: 30, n: 0.15, tau: 1e6 }, gmax: 1e4, sh: [2.0, 4.0], E: [0.7, 1.0], ys: [19, 23], uts: [35, 48], eb: [250, 450], delta: 16.4, Mw: 3e6, notInjectable: true, medical: true, tres: 20,
    refs: ["astmf648", "iso5834", "iso10993", "osswald"],
    note: "Implant-class UHMWPE powder/forms (ASTM F648 minimums: UTS 27 MPa, yield 19 MPa, elongation 250%). Not injection mouldable as supplied; see standard UHMWPE note." });
  tp("pp", "PP homopolymer (MFR ~12)", "PP", { rs: 0.905, rm: 0.75, Tm: 165, Tg: -10, Tp: [190, 270], Tmo: [20, 70], Tej: 90, Tdeg: 300, Tnf: 120, cp: 2700, k: 0.2, Hf: 207, Xc: 0.45,
    rheo: { eta0: 1500, Tref: 230, Ea: 42, n: 0.3, tau: 3e4 }, gmax: 1e5, sh: [1.0, 2.5], E: [1.1, 1.7], ys: [30, 38], uts: [32, 40], eb: [100, 600], delta: 16.8, Mw: 2.5e5 });
  tp("pp-copo", "PP impact copolymer", "PP", { rs: 0.9, rm: 0.75, Tm: 163, Tg: -10, Tp: [190, 270], Tmo: [20, 60], Tej: 85, Tdeg: 300, Tnf: 118, cp: 2700, k: 0.2, Hf: 207, Xc: 0.35,
    rheo: { eta0: 1200, Tref: 230, Ea: 42, n: 0.3, tau: 3e4 }, gmax: 1e5, sh: [1.2, 2.5], E: [0.8, 1.3], ys: [20, 28], uts: [22, 30], eb: [200, 600], delta: 16.8, Mw: 2.5e5 });
  tp("pp-med", "PP medical (ISO 10993 class)", "PP", { rs: 0.905, rm: 0.75, Tm: 165, Tg: -10, Tp: [190, 270], Tmo: [20, 70], Tej: 90, Tdeg: 300, Tnf: 120, cp: 2700, k: 0.2, Hf: 207, Xc: 0.45,
    rheo: { eta0: 1500, Tref: 230, Ea: 42, n: 0.3, tau: 3e4 }, gmax: 1e5, sh: [1.0, 2.5], E: [1.1, 1.7], ys: [30, 38], uts: [32, 40], eb: [100, 600], delta: 16.8, Mw: 2.5e5, medical: true, refs: ["iso10993", "osswald", "brandrup"],
    note: "Family-typical values for medical/pharma-class PP; certification (ISO 10993, USP Class VI) must be confirmed with the supplier of the actual grade." });
  tp("ps", "PS general purpose", "PS", { rs: 1.05, rm: 0.97, Tg: 100, Tp: [180, 260], Tmo: [20, 70], Tej: 85, Tdeg: 300, Tnf: 110, cp: 2100, k: 0.15, amorph: true,
    rheo: { eta0: 3000, Tref: 220, Ea: 100, n: 0.3, tau: 1.5e5 }, gmax: 4e4, sh: [0.3, 0.7], E: [3.0, 3.4], uts: [40, 55], eb: [1, 3], delta: 18.6, Mw: 2.5e5 });
  tp("hips", "HIPS", "PS", { rs: 1.04, rm: 0.96, Tg: 100, Tp: [180, 260], Tmo: [20, 70], Tej: 80, Tdeg: 300, Tnf: 110, cp: 2100, k: 0.15, amorph: true,
    rheo: { eta0: 4000, Tref: 220, Ea: 95, n: 0.3, tau: 1.5e5 }, gmax: 4e4, sh: [0.4, 0.7], E: [1.8, 2.4], ys: [20, 30], uts: [20, 32], eb: [30, 60], delta: 18.6, Mw: 2.2e5 });
  tp("san", "SAN", "SAN", { rs: 1.07, rm: 0.98, Tg: 106, Tp: [200, 270], Tmo: [40, 80], Tej: 90, Tdeg: 300, Tnf: 116, cp: 2000, k: 0.16, amorph: true,
    rheo: { eta0: 3500, Tref: 230, Ea: 100, n: 0.3, tau: 1.5e5 }, gmax: 4e4, sh: [0.3, 0.6], E: [3.4, 3.8], uts: [65, 80], eb: [2, 4], delta: 21.5, Mw: 1.5e5, dry: { T: 80, h: 3 }, hygro: true });
  tp("abs", "ABS", "ABS", { rs: 1.05, rm: 0.95, Tg: 105, Tp: [200, 270], Tmo: [40, 80], Tej: 85, Tdeg: 280, Tnf: 115, cp: 2200, k: 0.18, amorph: true,
    rheo: { eta0: 4000, Tref: 230, Ea: 85, n: 0.3, tau: 1.5e5 }, gmax: 4e4, sh: [0.4, 0.7], E: [2.0, 2.5], ys: [40, 50], uts: [40, 50], eb: [10, 50], dry: { T: 80, h: 3 }, hygro: true, delta: 19.2, Mw: 1.2e5, tres: 8 });
  tp("pmma", "PMMA", "PMMA", { rs: 1.18, rm: 1.09, Tg: 105, Tp: [210, 270], Tmo: [50, 90], Tej: 90, Tdeg: 280, Tnf: 115, cp: 2200, k: 0.19, amorph: true,
    rheo: { eta0: 8000, Tref: 240, Ea: 110, n: 0.3, tau: 2e5 }, gmax: 3e4, sh: [0.2, 0.8], E: [2.9, 3.3], uts: [65, 78], eb: [2, 6], dry: { T: 80, h: 4 }, hygro: true, delta: 19.0, Mw: 1e5, tres: 8 });
  tp("pc", "PC (polycarbonate)", "PC", { rs: 1.2, rm: 1.06, Tg: 147, Tp: [280, 320], Tmo: [70, 100], Tej: 125, Tdeg: 340, Tnf: 150, cp: 1900, k: 0.21, amorph: true,
    rheo: { eta0: 1500, Tref: 300, Ea: 110, n: 0.65, tau: 3e5 }, gmax: 4e4, sh: [0.5, 0.7], E: [2.2, 2.4], ys: [60, 65], uts: [60, 70], eb: [80, 150], dry: { T: 120, h: 4 }, hygro: true, delta: 19.8, Mw: 3e4, tres: 8 });
  tp("pc-med", "PC medical class", "PC", { rs: 1.2, rm: 1.06, Tg: 147, Tp: [280, 320], Tmo: [70, 100], Tej: 125, Tdeg: 340, Tnf: 150, cp: 1900, k: 0.21, amorph: true,
    rheo: { eta0: 1500, Tref: 300, Ea: 110, n: 0.65, tau: 3e5 }, gmax: 4e4, sh: [0.5, 0.7], E: [2.2, 2.4], ys: [60, 65], uts: [60, 70], eb: [80, 150], dry: { T: 120, h: 4 }, hygro: true, delta: 19.8, Mw: 3e4, tres: 8, medical: true, refs: ["iso10993", "osswald", "brandrup"],
    note: "Family-typical PC values; medical certification belongs to the specific grade and must be confirmed with the supplier." });
  tp("pvc", "PVC rigid", "PVC", { rs: 1.4, rm: 1.2, Tg: 80, Tp: [170, 200], Tmo: [20, 50], Tej: 70, Tdeg: 210, Tnf: 90, cp: 1500, k: 0.15, amorph: true,
    rheo: { eta0: 2e4, Tref: 185, Ea: 80, n: 0.25, tau: 1e5 }, gmax: 1e4, sh: [0.2, 0.6], E: [2.4, 3.0], ys: [40, 52], uts: [40, 52], eb: [20, 80], delta: 19.8, Mw: 8e4, tres: 3,
    note: "Thermally sensitive: releases HCl above ~200 C and in long residence. Keep melt temperature and residence time low." });
  tp("pa6", "PA6 (dry as moulded)", "PA6", { rs: 1.14, rm: 0.98, Tm: 220, Tg: 50, Tp: [240, 290], Tmo: [60, 100], Tej: 150, Tdeg: 330, Tnf: 195, cp: 2500, k: 0.23, Hf: 230, Xc: 0.35,
    rheo: { eta0: 400, Tref: 260, Ea: 60, n: 0.65, tau: 1.5e5 }, gmax: 5e4, sh: [0.7, 1.6], E: [2.6, 3.2], ys: [70, 85], uts: [70, 85], eb: [20, 200], dry: { T: 80, h: 8 }, hygro: true, delta: 25.5, Mw: 2.5e4 });
  tp("pa66", "PA66 (dry as moulded)", "PA66", { rs: 1.14, rm: 0.98, Tm: 262, Tg: 70, Tp: [275, 310], Tmo: [70, 100], Tej: 170, Tdeg: 340, Tnf: 238, cp: 2500, k: 0.24, Hf: 255, Xc: 0.4,
    rheo: { eta0: 250, Tref: 285, Ea: 65, n: 0.7, tau: 1.5e5 }, gmax: 5e4, sh: [0.8, 2.0], E: [2.8, 3.4], ys: [75, 85], uts: [80, 90], eb: [15, 60], dry: { T: 80, h: 8 }, hygro: true, delta: 27.8, Mw: 2.5e4 });
  tp("pa12", "PA12", "PA12", { rs: 1.01, rm: 0.9, Tm: 178, Tg: 45, Tp: [200, 260], Tmo: [40, 90], Tej: 120, Tdeg: 330, Tnf: 150, cp: 2400, k: 0.24, Hf: 209, Xc: 0.3,
    rheo: { eta0: 500, Tref: 230, Ea: 55, n: 0.55, tau: 1e5 }, gmax: 5e4, sh: [0.8, 1.5], E: [1.2, 1.6], ys: [40, 48], uts: [45, 55], eb: [100, 300], dry: { T: 80, h: 4 }, hygro: true, delta: 22.5, Mw: 3e4 });
  tp("pom", "POM copolymer", "POM", { rs: 1.41, rm: 1.17, Tm: 165, Tg: -60, Tp: [180, 230], Tmo: [60, 120], Tej: 130, Tdeg: 240, Tnf: 148, cp: 2500, k: 0.22, Hf: 326, Xc: 0.7,
    rheo: { eta0: 1000, Tref: 200, Ea: 50, n: 0.45, tau: 5e4 }, gmax: 4e4, sh: [1.8, 2.2], E: [2.7, 3.1], ys: [60, 70], uts: [60, 70], eb: [30, 60], delta: 22.5, Mw: 5e4, tres: 6,
    note: "Degrades (formaldehyde release) above ~240 C and when contaminated with PVC." });
  tp("pet", "PET (injection grade)", "PET", { rs: 1.38, rm: 1.2, Tm: 255, Tg: 75, Tp: [265, 295], Tmo: [20, 140], Tej: 100, Tdeg: 310, Tnf: 200, cp: 2200, k: 0.22, Hf: 140, Xc: 0.35,
    rheo: { eta0: 500, Tref: 280, Ea: 60, n: 0.7, tau: 1.5e5 }, gmax: 5e4, sh: [0.3, 1.8], E: [2.7, 3.1], ys: [55, 60], uts: [55, 75], eb: [30, 300], dry: { T: 150, h: 5 }, hygro: true, delta: 21.8, Mw: 2.5e4, tres: 8 });
  tp("pbt", "PBT", "PBT", { rs: 1.31, rm: 1.15, Tm: 225, Tg: 45, Tp: [235, 270], Tmo: [40, 100], Tej: 130, Tdeg: 300, Tnf: 195, cp: 2200, k: 0.21, Hf: 140, Xc: 0.4,
    rheo: { eta0: 300, Tref: 250, Ea: 55, n: 0.7, tau: 1.5e5 }, gmax: 5e4, sh: [1.3, 2.2], E: [2.3, 2.8], ys: [50, 60], uts: [50, 60], eb: [50, 300], dry: { T: 120, h: 4 }, hygro: true, delta: 21.3, Mw: 3e4 });
  tp("peek", "PEEK", "PEEK", { rs: 1.3, rm: 1.2, Tm: 343, Tg: 143, Tp: [360, 400], Tmo: [160, 200], Tej: 220, Tdeg: 560, Tnf: 305, cp: 2200, k: 0.25, Hf: 130, Xc: 0.35,
    rheo: { eta0: 600, Tref: 380, Ea: 80, n: 0.6, tau: 1e5 }, gmax: 1e5, sh: [1.0, 1.4], E: [3.5, 4.1], ys: [95, 100], uts: [95, 100], eb: [30, 60], dry: { T: 150, h: 3 }, hygro: true, delta: 21.0, Mw: 8e4, conf: "typical" });
  tp("peek-med", "PEEK implant class (ASTM F2026)", "PEEK", { rs: 1.3, rm: 1.2, Tm: 343, Tg: 143, Tp: [360, 400], Tmo: [160, 200], Tej: 220, Tdeg: 560, Tnf: 305, cp: 2200, k: 0.25, Hf: 130, Xc: 0.35,
    rheo: { eta0: 600, Tref: 380, Ea: 80, n: 0.6, tau: 1e5 }, gmax: 1e5, sh: [1.0, 1.4], E: [3.5, 4.1], ys: [95, 100], uts: [95, 100], eb: [30, 60], dry: { T: 150, h: 3 }, hygro: true, delta: 21.0, Mw: 8e4, medical: true, refs: ["astmf2026", "iso10993", "osswald"],
    note: "Family-typical natural PEEK values; implant-grade status applies to the supplier grade, not to this generic record." });
  tp("pps", "PPS", "PPS", { rs: 1.35, rm: 1.2, Tm: 280, Tg: 90, Tp: [300, 340], Tmo: [130, 160], Tej: 200, Tdeg: 450, Tnf: 235, cp: 1900, k: 0.24, Hf: 150, Xc: 0.35,
    rheo: { eta0: 200, Tref: 320, Ea: 50, n: 0.65, tau: 1e5 }, gmax: 1e5, sh: [0.8, 1.4], E: [3.3, 4.0], ys: null, uts: [65, 85], eb: [1, 3], dry: { T: 140, h: 3 }, hygro: false, delta: 21.0, Mw: 3e4 });
  tp("pei", "PEI", "PEI", { rs: 1.27, rm: 1.15, Tg: 217, Tp: [340, 400], Tmo: [100, 160], Tej: 190, Tdeg: 500, Tnf: 220, cp: 2000, k: 0.24, amorph: true,
    rheo: { eta0: 3000, Tref: 370, Ea: 130, n: 0.55, tau: 2e5 }, gmax: 5e4, sh: [0.5, 0.7], E: [3.0, 3.4], ys: [105, 110], uts: [105, 110], eb: [60, 80], dry: { T: 150, h: 4 }, hygro: true, delta: 22.0, Mw: 3e4 });
  tp("psu", "PSU", "PSU", { rs: 1.24, rm: 1.12, Tg: 190, Tp: [330, 380], Tmo: [100, 160], Tej: 175, Tdeg: 450, Tnf: 200, cp: 2000, k: 0.22, amorph: true,
    rheo: { eta0: 3000, Tref: 350, Ea: 110, n: 0.55, tau: 2e5 }, gmax: 5e4, sh: [0.6, 0.8], E: [2.5, 2.7], ys: [70, 75], uts: [70, 80], eb: [50, 100], dry: { T: 135, h: 4 }, hygro: true, delta: 20.3, Mw: 3e4 });
  tp("pvdf", "PVDF", "PVDF", { rs: 1.78, rm: 1.45, Tm: 170, Tg: -35, Tp: [200, 260], Tmo: [60, 90], Tej: 120, Tdeg: 350, Tnf: 140, cp: 2000, k: 0.19, Hf: 105, Xc: 0.45,
    rheo: { eta0: 3000, Tref: 230, Ea: 55, n: 0.35, tau: 5e4 }, gmax: 5e4, sh: [2.0, 3.0], E: [1.5, 2.0], ys: [40, 55], uts: [40, 55], eb: [20, 200], delta: 23.2, Mw: 2.5e5 });
  tp("tpu", "TPU (aromatic, ~90 Shore A)", "TPU", { rs: 1.18, rm: 1.05, Tm: 190, Tg: -40, Tp: [190, 230], Tmo: [20, 50], Tej: 60, Tdeg: 280, Tnf: 120, cp: 1900, k: 0.2, Hf: 60, Xc: 0.3,
    rheo: { eta0: 2000, Tref: 210, Ea: 60, n: 0.45, tau: 5e4 }, gmax: 5e4, sh: [0.8, 1.5], E: [0.02, 0.1], uts: [30, 50], eb: [350, 600], dry: { T: 100, h: 3 }, hygro: true, delta: 20.5, Mw: 1.2e5 });
  tp("tpe", "TPE-S (SEBS, ~60 Shore A)", "TPE", { rs: 0.92, rm: 0.82, Tg: -50, Tp: [180, 230], Tmo: [20, 40], Tej: 50, Tdeg: 270, Tnf: 90, cp: 2200, k: 0.17, amorph: true,
    rheo: { eta0: 4000, Tref: 200, Ea: 55, n: 0.35, tau: 4e4 }, gmax: 5e4, sh: [1.0, 2.0], E: [0.005, 0.02], uts: [5, 12], eb: [400, 700], delta: 17.5, Mw: 1.5e5 });
  tp("pla", "PLA", "PLA", { rs: 1.24, rm: 1.1, Tm: 170, Tg: 60, Tp: [185, 225], Tmo: [20, 100], Tej: 60, Tdeg: 250, Tnf: 105, cp: 2100, k: 0.19, Hf: 93, Xc: 0.3,
    rheo: { eta0: 1500, Tref: 200, Ea: 70, n: 0.6, tau: 1e5 }, gmax: 4e4, sh: [0.2, 0.6], E: [3.4, 3.8], ys: [50, 65], uts: [50, 65], eb: [2, 6], dry: { T: 80, h: 4 }, hygro: true, delta: 21.5, Mw: 1.5e5, tres: 6 });
  tp("lcp", "LCP (unfilled)", "LCP", { rs: 1.4, rm: 1.3, Tm: 280, Tg: 100, Tp: [280, 330], Tmo: [70, 120], Tej: 180, Tdeg: 450, Tnf: 255, cp: 1800, k: 0.25, Hf: 20, Xc: 0.5,
    rheo: { eta0: 500, Tref: 300, Ea: 70, n: 0.25, tau: 1e4 }, gmax: 1e5, sh: [0.1, 0.5], E: [9, 11], uts: [150, 190], eb: [2, 4], dry: { T: 150, h: 4 }, hygro: false, delta: 23.0, Mw: 2.5e4 });
  tp("ppe", "PPE/PS blend (modified PPO)", "PPE", { rs: 1.06, rm: 0.97, Tg: 135, Tp: [250, 300], Tmo: [60, 100], Tej: 115, Tdeg: 320, Tnf: 140, cp: 2100, k: 0.18, amorph: true,
    rheo: { eta0: 4000, Tref: 270, Ea: 100, n: 0.3, tau: 2e5 }, gmax: 4e4, sh: [0.5, 0.7], E: [2.4, 2.7], ys: [55, 65], uts: [55, 65], eb: [20, 60], dry: { T: 100, h: 3 }, hygro: true, delta: 19.0, Mw: 4e4 });
  // compatibilisers (additives): `compat` lists the polymer families they couple
  tp("ppgma", "PP-g-MA compatibiliser", "PP", { role: "compatibilizer", compat: ["PP", "PA6", "PA66", "PA12", "PET", "PBT"], rs: 0.91, rm: 0.75, Tm: 160, Tg: -10, Tp: [190, 260], Tmo: [20, 60], Tej: 90, Tdeg: 300, Tnf: 118, cp: 2700, k: 0.2, Hf: 207, Xc: 0.35,
    rheo: { eta0: 150, Tref: 230, Ea: 40, n: 0.4, tau: 3e4 }, gmax: 1e5, sh: [1.2, 2.5], E: [0.9, 1.3], uts: [25, 32], eb: [10, 100], delta: 16.8, Mw: 5e4, conf: "estimated" });
  tp("pegma", "PE-g-MA compatibiliser", "PE", { role: "compatibilizer", compat: ["PE", "PA6", "PA66", "PA12", "PET", "PBT"], rs: 0.93, rm: 0.76, Tm: 125, Tg: -120, Tp: [170, 250], Tmo: [20, 50], Tej: 80, Tdeg: 300, Tnf: 110, cp: 2700, k: 0.25, Hf: 293, Xc: 0.4,
    rheo: { eta0: 300, Tref: 190, Ea: 30, n: 0.4, tau: 3e4 }, gmax: 1e5, sh: [1.5, 3.5], E: [0.2, 0.8], uts: [15, 30], eb: [100, 600], delta: 16.4, Mw: 6e4, conf: "estimated" });
  tp("sebsgma", "SEBS-g-MA compatibiliser", "TPE", { role: "compatibilizer", compat: ["PS", "PE", "PP", "PA6", "PA66", "PPE", "ABS"], rs: 0.91, rm: 0.82, Tg: -50, Tp: [180, 240], Tmo: [20, 40], Tej: 50, Tdeg: 270, Tnf: 90, cp: 2200, k: 0.17, amorph: true,
    rheo: { eta0: 4000, Tref: 200, Ea: 55, n: 0.35, tau: 4e4 }, gmax: 5e4, sh: [1.0, 2.0], E: [0.01, 0.05], uts: [8, 15], eb: [400, 700], delta: 17.5, Mw: 1e5, conf: "estimated" });
  tp("sma", "SMA (styrene-maleic anhydride) compatibiliser", "SAN", { role: "compatibilizer", compat: ["ABS", "SAN", "PS", "PA6", "PA66", "PA12"], rs: 1.08, rm: 0.99, Tg: 120, Tp: [200, 260], Tmo: [40, 80], Tej: 100, Tdeg: 290, Tnf: 130, cp: 2000, k: 0.16, amorph: true,
    rheo: { eta0: 3500, Tref: 230, Ea: 100, n: 0.3, tau: 1.5e5 }, gmax: 4e4, sh: [0.3, 0.6], E: [3.2, 3.6], uts: [50, 70], eb: [1, 3], delta: 21.5, Mw: 1.5e5, conf: "estimated" });
  // binder constituents (wax-based binder systems for powder injection moulding)
  tp("pw", "Paraffin wax (binder)", "WAX", { role: "binder", rs: 0.9, rm: 0.76, Tm: 58, Tg: -50, Tp: [60, 120], Tmo: [15, 40], Tej: 40, Tdeg: 220, Tnf: 50, cp: 2500, k: 0.25, Hf: 200, Xc: 0.7,
    rheo: { eta0: 0.05, Tref: 80, Ea: 30, n: 0.95, tau: 1e6 }, gmax: 1e6, sh: [0, 0], E: [0.1, 0.3], uts: [1, 3], eb: [1, 5], delta: 16.0, Mw: 500, refs: ["german", "germanpim", "heaney"], conf: "estimated", tres: 60 });
  tp("cw", "Carnauba wax (binder)", "WAX", { role: "binder", rs: 0.97, rm: 0.85, Tm: 82, Tg: -50, Tp: [85, 130], Tmo: [15, 40], Tej: 55, Tdeg: 250, Tnf: 72, cp: 2400, k: 0.25, Hf: 180, Xc: 0.6,
    rheo: { eta0: 0.3, Tref: 100, Ea: 35, n: 0.95, tau: 1e6 }, gmax: 1e6, sh: [0, 0], E: [0.5, 1.0], uts: [3, 8], eb: [1, 3], delta: 17.0, Mw: 800, refs: ["german", "germanpim"], conf: "estimated", tres: 60 });
  tp("sa", "Stearic acid (surfactant)", "WAX", { role: "binder", rs: 0.94, rm: 0.85, Tm: 69, Tg: -50, Tp: [70, 130], Tmo: [15, 40], Tej: 45, Tdeg: 230, Tnf: 60, cp: 2400, k: 0.2, Hf: 200, Xc: 0.6,
    rheo: { eta0: 0.01, Tref: 90, Ea: 30, n: 1, tau: 1e6 }, gmax: 1e6, sh: [0, 0], E: [0.1, 0.5], uts: [1, 3], eb: [1, 3], delta: 17.5, Mw: 284, refs: ["german", "germanpim"], conf: "estimated", tres: 60 });
  tp("peg", "PEG (water-soluble binder)", "PEG", { role: "binder", rs: 1.2, rm: 1.1, Tm: 60, Tg: -60, Tp: [65, 140], Tmo: [15, 40], Tej: 45, Tdeg: 250, Tnf: 52, cp: 2200, k: 0.25, Hf: 200, Xc: 0.7,
    rheo: { eta0: 1.0, Tref: 100, Ea: 35, n: 0.9, tau: 1e6 }, gmax: 1e6, sh: [0, 0], E: [0.5, 1.0], uts: [5, 10], eb: [1, 5], delta: 20.2, Mw: 8000, refs: ["german", "heaney"], conf: "estimated", tres: 30 });

  // ---------- thermosets and rubbers (cure kinetics: t90 at Tref, activation energy Ea) ----------
  function th(id, name, cls, fam, o) {
    const m = Object.assign({ id, name, fam, cls, amorph: true, Hf: 0, Xc: 0, dry: null, hygro: false, Tm: null, Tg: null, refs: ["osswald", "rosato", "kamal", "castro", "coran"], conf: "typical",
      rheoConf: "estimated (family-typical)", tres: cls === "rubber" ? 30 : 8, uts: null, ys: null, delta: 20, Mw: 1e5, Tej: null }, o);
    m.Tpm = (m.Tp[0] + m.Tp[1]) / 2;
    m.Tej = m.Tmo[1];
    M.push(m);
  }
  th("pf", "Phenolic (PF) moulding compound, wood-flour", "thermoset", "PF", { rs: 1.4, rm: 1.4, Tp: [70, 100], Tmo: [165, 185], Tdeg: 250, Tnf: 60, cp: 1500, k: 0.3,
    rheo: { eta0: 2000, Tref: 90, Ea: 40, n: 0.3, tau: 5e4 }, gmax: 2e4, cure: { Tref: 170, t90: 60, Ea: 80, dH: 100, agel: 0.5 }, sh: [0.5, 1.0], E: [6, 9], uts: [50, 70], eb: [0.5, 1], delta: 24, Mw: 5e3 });
  th("emc", "Epoxy moulding compound (silica-filled)", "thermoset", "EP", { rs: 1.9, rm: 1.9, Tp: [80, 120], Tmo: [165, 185], Tdeg: 280, Tnf: 70, cp: 1000, k: 0.7,
    rheo: { eta0: 200, Tref: 100, Ea: 50, n: 0.4, tau: 3e4 }, gmax: 2e4, cure: { Tref: 175, t90: 70, Ea: 80, dH: 40, agel: 0.5 }, sh: [0.2, 0.5], E: [20, 25], uts: [100, 150], eb: [0.5, 1], delta: 22, Mw: 1e3 });
  th("upbmc", "Unsaturated polyester BMC (GF + CaCO3)", "thermoset", "UP", { rs: 1.8, rm: 1.8, Tp: [30, 60], Tmo: [140, 170], Tdeg: 250, Tnf: 30, cp: 1200, k: 0.5,
    rheo: { eta0: 4000, Tref: 40, Ea: 40, n: 0.25, tau: 5e4 }, gmax: 2e4, cure: { Tref: 150, t90: 60, Ea: 90, dH: 80, agel: 0.4 }, sh: [0.05, 0.3], E: [12, 16], uts: [30, 60], eb: [0.5, 1], delta: 20, Mw: 3e3 });
  th("nr", "Natural rubber compound (sulphur cure)", "rubber", "NR", { rs: 1.1, rm: 1.1, Tp: [70, 100], Tmo: [160, 190], Tdeg: 200, Tnf: 40, cp: 2000, k: 0.2,
    rheo: { eta0: 2e5, Tref: 90, Ea: 30, n: 0.2, tau: 5e4 }, gmax: 1e4, cure: { Tref: 170, t90: 150, Ea: 90, dH: 20, agel: 0.1 }, sh: [1.5, 3.0], E: [0.002, 0.005], uts: [15, 25], eb: [400, 700], delta: 16.5, Mw: 5e5, refs: ["coran", "osswald", "rosato"] });
  th("epdm", "EPDM compound", "rubber", "EPDM", { rs: 1.1, rm: 1.1, Tp: [70, 100], Tmo: [160, 190], Tdeg: 220, Tnf: 40, cp: 2000, k: 0.2,
    rheo: { eta0: 2e5, Tref: 90, Ea: 35, n: 0.2, tau: 5e4 }, gmax: 1e4, cure: { Tref: 170, t90: 180, Ea: 90, dH: 20, agel: 0.1 }, sh: [1.5, 3.0], E: [0.002, 0.006], uts: [8, 15], eb: [300, 600], delta: 16.0, Mw: 2e5, refs: ["coran", "osswald", "rosato"] });
  th("nbr", "NBR compound", "rubber", "NBR", { rs: 1.2, rm: 1.2, Tp: [70, 100], Tmo: [160, 190], Tdeg: 220, Tnf: 40, cp: 1900, k: 0.22,
    rheo: { eta0: 2e5, Tref: 90, Ea: 35, n: 0.2, tau: 5e4 }, gmax: 1e4, cure: { Tref: 170, t90: 150, Ea: 90, dH: 20, agel: 0.1 }, sh: [1.5, 3.0], E: [0.003, 0.008], uts: [10, 20], eb: [300, 500], delta: 19.0, Mw: 2e5, refs: ["coran", "osswald", "rosato"] });
  th("lsr", "Liquid silicone rubber (platinum cure)", "rubber", "LSR", { rs: 1.1, rm: 1.1, Tp: [15, 40], Tmo: [160, 200], Tdeg: 250, Tnf: 20, cp: 1500, k: 0.25,
    rheo: { eta0: 1500, Tref: 25, Ea: 15, n: 0.5, tau: 2e4 }, gmax: 1e5, cure: { Tref: 180, t90: 20, Ea: 80, dH: 30, agel: 0.1 }, sh: [2.0, 3.5], E: [0.0015, 0.005], uts: [6, 10], eb: [400, 800], delta: 15.5, Mw: 5e5, medical: true,
    refs: ["coran", "osswald", "iso10993"], note: "Cold barrel (<40 C), hot mould. Medical/implant-class LSR grades exist; certification belongs to the supplier grade." });
  th("fkm", "FKM fluoroelastomer compound", "rubber", "FKM", { rs: 1.85, rm: 1.85, Tp: [70, 100], Tmo: [170, 200], Tdeg: 300, Tnf: 40, cp: 1200, k: 0.25,
    rheo: { eta0: 3e5, Tref: 90, Ea: 35, n: 0.2, tau: 6e4 }, gmax: 1e4, cure: { Tref: 180, t90: 240, Ea: 100, dH: 20, agel: 0.1 }, sh: [1.5, 3.0], E: [0.005, 0.01], uts: [10, 18], eb: [150, 300], delta: 18.0, Mw: 2e5, refs: ["coran", "osswald", "rosato"] });

  // ---------- fillers / reinforcements (used as blend components; vol fraction drives composite model) ----------
  function fl(id, name, o) {
    M.push(Object.assign({ id, name, cls: "filler", fam: "FILLER", role: "filler", conf: "typical", refs: ["mallick", "halpin", "kd"], Tdeg: 1000, Tp: [0, 1000], Tmo: [0, 1000], Tnf: 0, Tej: 0 }, o));
  }
  fl("gf", "E-glass fibre (short, in part)", { rs: 2.54, E: 72, uts: 2000, cp: 800, k: 1.0, AR: 30, phim: 0.4, shape: "fibre", dia: 13, delta: 22 });
  fl("cf", "Carbon fibre PAN (short, in part)", { rs: 1.78, E: 230, uts: 3500, cp: 710, k: 10, AR: 30, phim: 0.4, shape: "fibre", dia: 7, delta: 24 });
  fl("talc", "Talc", { rs: 2.75, E: 35, uts: 0, cp: 870, k: 2.0, AR: 8, phim: 0.45, shape: "platelet", delta: 22 });
  fl("caco3", "Calcium carbonate", { rs: 2.71, E: 35, uts: 0, cp: 840, k: 2.7, AR: 1.2, phim: 0.6, shape: "particle", delta: 22 });
  fl("gbead", "Glass beads", { rs: 2.5, E: 70, uts: 0, cp: 800, k: 1.0, AR: 1, phim: 0.62, shape: "particle", delta: 22 });
  fl("silica", "Fused silica", { rs: 2.2, E: 73, uts: 0, cp: 750, k: 1.4, AR: 1, phim: 0.6, shape: "particle", delta: 22 });
  fl("wood", "Wood flour / cellulose fibre", { rs: 1.4, E: 8, uts: 100, cp: 1700, k: 0.2, AR: 5, phim: 0.4, shape: "fibre", dia: 30, delta: 25, Tdeg: 200 });

  // ---------- sinterable powders (ceramic + metal injection moulding feedstock components) ----------
  // sinter: {T C, rel final density, mech sintered (E GPa, ys, uts MPa, eb %), flex: ceramics report flexural strength}
  function pw(id, name, kind, o) {
    M.push(Object.assign({ id, name, cls: kind, fam: "POWDER", role: "powder", conf: "typical", refs: ["german", "heaney", "mpif35", "asm", "ceramics"], Tdeg: 3000, Tp: [0, 3000], Tmo: [0, 3000], Tnf: 0, Tej: 0, phim: 0.7, shape: "particle", AR: 1, delta: 25 }, o));
  }
  pw("p316l", "316L stainless steel powder", "metal", { rs: 7.95, cp: 500, k: 15, sinter: { T: 1360, rel: 0.97, atm: "H2 or vacuum", E: 190, ys: [150, 200], uts: [480, 560], eb: [40, 60] }, group: "ferrous" });
  pw("p174", "17-4PH stainless steel powder", "metal", { rs: 7.78, cp: 460, k: 18, sinter: { T: 1340, rel: 0.96, atm: "H2 or vacuum", E: 190, ys: [800, 1100], uts: [1000, 1300], eb: [3, 10] }, group: "ferrous", note: "Properties after H900-type heat treatment; as-sintered is lower." });
  pw("pfe2ni", "Fe-2Ni low-alloy steel powder (MIM-2200 type)", "metal", { rs: 7.85, cp: 450, k: 40, sinter: { T: 1250, rel: 0.96, atm: "H2 / N2-H2", E: 190, ys: [120, 260], uts: [290, 430], eb: [20, 35] }, group: "ferrous" });
  pw("pti64", "Ti-6Al-4V powder", "metal", { rs: 4.43, cp: 526, k: 7, sinter: { T: 1250, rel: 0.97, atm: "high vacuum / argon", E: 110, ys: [750, 850], uts: [850, 960], eb: [10, 16] }, group: "non-ferrous" });
  pw("pcu", "Copper powder", "metal", { rs: 8.94, cp: 385, k: 390, sinter: { T: 1050, rel: 0.95, atm: "H2", E: 110, ys: [60, 100], uts: [180, 240], eb: [20, 35] }, group: "non-ferrous" });
  pw("pcocr", "CoCrMo (F75-type) powder", "metal", { rs: 8.3, cp: 450, k: 14, sinter: { T: 1300, rel: 0.97, atm: "vacuum", E: 210, ys: [450, 650], uts: [650, 1000], eb: [10, 25] }, group: "non-ferrous", medical: true });
  pw("pal2o3", "Alumina (Al2O3, 99.5%) powder", "ceramic", { rs: 3.96, cp: 880, k: 30, sinter: { T: 1600, rel: 0.98, atm: "air", E: 380, ys: null, uts: [300, 400], eb: [0, 0], flexural: true }, group: "oxide ceramic", phim: 0.64 });
  pw("pzro2", "Zirconia (3Y-TZP) powder", "ceramic", { rs: 6.05, cp: 450, k: 2.5, sinter: { T: 1450, rel: 0.99, atm: "air", E: 205, ys: null, uts: [900, 1200], eb: [0, 0], flexural: true }, group: "oxide ceramic", phim: 0.62 });
  pw("psi3n4", "Silicon nitride powder", "ceramic", { rs: 3.2, cp: 700, k: 30, sinter: { T: 1750, rel: 0.98, atm: "N2 (gas-pressure)", E: 300, ys: null, uts: [700, 1000], eb: [0, 0], flexural: true }, group: "non-oxide ceramic", phim: 0.6 });

  // ---------- ready-made recipes ----------
  // parts: [id, weight-fraction(%) ] except powder items given as vol% under `vol`
  IM.presets = [
    { name: "PP + 30 wt% glass fibre + 2 wt% PP-g-MA", parts: [["pp", 68], ["gf", 30], ["ppgma", 2]] },
    { name: "PA66 + 30 wt% glass fibre", parts: [["pa66", 70], ["gf", 30]] },
    { name: "PA6 + 30 wt% glass fibre", parts: [["pa6", 70], ["gf", 30]] },
    { name: "PBT + 30 wt% glass fibre", parts: [["pbt", 70], ["gf", 30]] },
    { name: "PEEK + 30 wt% carbon fibre", parts: [["peek", 70], ["cf", 30]] },
    { name: "PC / ABS 70/30", parts: [["pc", 70], ["abs", 30]] },
    { name: "PA6 / ABS 60/40 + 5 wt% SMA", parts: [["pa6", 57], ["abs", 38], ["sma", 5]] },
    { name: "PP / HDPE 50/50", parts: [["pp", 50], ["hdpe", 50]] },
    { name: "UHMWPE / HDPE 20/80 (research blend)", parts: [["uhmwpe", 20], ["hdpe", 80]] },
    { name: "PP / PA6 70/30 without compatibiliser (test case)", parts: [["pp", 70], ["pa6", 30]] },
    { name: "PP / PA6 65/30 + 5 wt% PP-g-MA", parts: [["pp", 62], ["pa6", 30], ["ppgma", 8]] },
    { name: "PP + 20 wt% talc", parts: [["pp", 80], ["talc", 20]] },
    { name: "316L MIM feedstock (60 vol% powder, wax-PP binder)", vol: [["p316l", 60], ["pw", 27.6], ["pp", 12], ["sa", 0.4]] },
    { name: "17-4PH MIM feedstock (62 vol% powder, wax-PP binder)", vol: [["p174", 62], ["pw", 26.2], ["pp", 11.4], ["sa", 0.4]] },
    { name: "Ti-6Al-4V MIM feedstock (62 vol% powder, wax-HDPE binder)", vol: [["pti64", 62], ["pw", 26.2], ["hdpe", 11.4], ["sa", 0.4]] },
    { name: "Alumina CIM feedstock (55 vol% powder, wax-PP binder)", vol: [["pal2o3", 55], ["pw", 31], ["pp", 13.5], ["sa", 0.5]] },
    { name: "Zirconia 3Y CIM feedstock (48 vol% powder, wax-PP binder)", vol: [["pzro2", 48], ["pw", 36], ["pp", 15.5], ["sa", 0.5]] }
  ];

  // ---------- machines (generic series; edit to your machine) ----------
  // clamp t, screw D mm, stroke mm, Pmax melt MPa, Qmax cm3/s, tie-bar spacing mm, drag-flow screw channel depth fraction
  IM.machines = [
    { id: "m20", name: "Lab machine 20 t", clamp: 20, D: 18, stroke: 70, Pmax: 220, Qmax: 25, tie: 250 },
    { id: "m35", name: "Lab machine 35 t", clamp: 35, D: 22, stroke: 80, Pmax: 220, Qmax: 40, tie: 300 },
    { id: "m50", name: "50 t", clamp: 50, D: 28, stroke: 100, Pmax: 200, Qmax: 65, tie: 360 },
    { id: "m80", name: "80 t", clamp: 80, D: 32, stroke: 120, Pmax: 200, Qmax: 90, tie: 420 },
    { id: "m120", name: "120 t", clamp: 120, D: 35, stroke: 140, Pmax: 200, Qmax: 120, tie: 470 },
    { id: "m150", name: "150 t", clamp: 150, D: 40, stroke: 160, Pmax: 180, Qmax: 160, tie: 520 },
    { id: "m220", name: "220 t", clamp: 220, D: 45, stroke: 180, Pmax: 180, Qmax: 200, tie: 580 },
    { id: "m300", name: "300 t", clamp: 300, D: 50, stroke: 200, Pmax: 180, Qmax: 260, tie: 650 },
    { id: "m450", name: "450 t", clamp: 450, D: 60, stroke: 240, Pmax: 170, Qmax: 400, tie: 760 },
    { id: "m650", name: "650 t", clamp: 650, D: 70, stroke: 280, Pmax: 160, Qmax: 600, tie: 900 },
    { id: "m1000", name: "1000 t", clamp: 1000, D: 85, stroke: 340, Pmax: 150, Qmax: 900, tie: 1100 }
  ];

  // ---------- known blend pairs: thermodynamic verdict + practical verdict (literature-general; verify for your grades) ----------
  // th: miscible | partial | immiscible ; pr: ok | usable | compat | poor | degrade
  IM.pairs = {
    "PPE|PS": { th: "miscible", pr: "ok", note: "Classic fully miscible pair (single Tg over the whole range).", refs: ["utracki", "paul"] },
    "PMMA|SAN": { th: "miscible", pr: "ok", note: "Miscible within a limited acrylonitrile-content window of the SAN; check AN content.", refs: ["utracki", "paul"] },
    "ABS|PC": { th: "partial", pr: "ok", note: "Partially miscible via the SAN phase; established commercial alloy.", refs: ["utracki", "paul"] },
    "PBT|PC": { th: "partial", pr: "usable", note: "Reactive (transesterification) blend; commercial alloys exist but need a transesterification quencher and dry material.", refs: ["utracki", "paul"] },
    "PC|PET": { th: "partial", pr: "usable", note: "Reactive blend; commercial alloys exist; control residence time and moisture.", refs: ["utracki", "paul"] },
    "PBT|PET": { th: "miscible", pr: "ok", note: "Melt-miscible through transesterification; keep residence time short to avoid randomisation of the copolymer.", refs: ["utracki", "paul"] },
    "PA6|PA66": { th: "miscible", pr: "ok", note: "Melt-miscible via amide interchange; PA6 limits the melting point and crystallinity of PA66.", refs: ["utracki", "paul"] },
    "PE|PP": { th: "immiscible", pr: "usable", note: "Immiscible but widely processed (recyclate, impact modification); poor interfacial adhesion lowers ductility and strength versus additive prediction.", refs: ["utracki", "paul"] },
    "PP|PS": { th: "immiscible", pr: "compat", note: "Strongly immiscible; needs an SEBS-type compatibiliser.", refs: ["utracki", "paul"] },
    "PA6|PP": { th: "immiscible", pr: "compat", note: "Immiscible; commercial alloys use PP-g-MA to compatibilise.", refs: ["utracki", "paul"] },
    "PA66|PP": { th: "immiscible", pr: "compat", note: "Immiscible; needs PP-g-MA.", refs: ["utracki", "paul"] },
    "PA12|PP": { th: "immiscible", pr: "compat", note: "Immiscible; needs PP-g-MA.", refs: ["utracki", "paul"] },
    "PA6|PE": { th: "immiscible", pr: "compat", note: "Immiscible; needs PE-g-MA.", refs: ["utracki", "paul"] },
    "PA66|PE": { th: "immiscible", pr: "compat", note: "Immiscible; needs PE-g-MA.", refs: ["utracki", "paul"] },
    "PE|PS": { th: "immiscible", pr: "compat", note: "Immiscible; needs SEBS or similar block copolymer.", refs: ["utracki", "paul"] },
    "ABS|PP": { th: "immiscible", pr: "compat", note: "Immiscible; poor adhesion without compatibiliser.", refs: ["utracki", "paul"] },
    "ABS|PA6": { th: "immiscible", pr: "compat", note: "Immiscible; commercial alloys use SMA-type reactive compatibiliser.", refs: ["utracki", "paul"] },
    "ABS|PA66": { th: "immiscible", pr: "compat", note: "Immiscible; needs SMA-type reactive compatibiliser.", refs: ["utracki", "paul"] },
    "PA6|PC": { th: "immiscible", pr: "poor", note: "Immiscible and reactive; difficult to keep stable morphology.", refs: ["utracki", "paul"] },
    "PC|PP": { th: "immiscible", pr: "poor", note: "Strongly immiscible with very different processing windows; poor adhesion.", refs: ["utracki", "paul"] },
    "PMMA|PS": { th: "immiscible", pr: "compat", note: "Immiscible; brittle without a compatibiliser such as SMMA.", refs: ["utracki", "paul"] },
    "PMMA|PVC": { th: "partial", pr: "usable", note: "Compatible over part of the composition range.", refs: ["utracki", "paul"] },
    "ABS|PVC": { th: "partial", pr: "ok", note: "Established commercial blend; PVC limits the processing temperature.", refs: ["utracki", "paul"] },
    "PE|PVC": { th: "immiscible", pr: "compat", note: "Immiscible; PVC limits the processing temperature.", refs: ["utracki", "paul"] },
    "PEEK|PEI": { th: "miscible", pr: "ok", note: "Miscible in the amorphous phase; blend Tg between the two; processing at the PEEK temperature range.", refs: ["utracki", "paul"] },
    "PEEK|PPS": { th: "immiscible", pr: "poor", note: "Immiscible; very different melt temperatures.", refs: ["utracki"] },
    "PE|PE": { th: "partial", pr: "ok", note: "Polyethylene grades are compatible and co-crystallise to a large degree; viscosity ratio governs mixing.", refs: ["utracki", "paul"] },
    "PP|PP": { th: "miscible", pr: "ok", note: "Same polymer family.", refs: ["utracki"] },
    "PLA|PP": { th: "immiscible", pr: "compat", note: "Immiscible; needs a compatibiliser; PLA hydrolyses unless dried.", refs: ["utracki"] },
    "POM|TPU": { th: "partial", pr: "usable", note: "Used commercially as impact-modified POM; keep POM below 220 C.", refs: ["utracki"] },
    "PC|TPU": { th: "partial", pr: "usable", note: "Commercial PC/TPU blends exist; drying is critical.", refs: ["utracki"] },
    "PA12|PA6": { th: "partial", pr: "usable", note: "Amide exchange gives partial miscibility; blends have lower crystallinity.", refs: ["utracki"] },
    "PA12|PA66": { th: "partial", pr: "usable", note: "Amide exchange gives partial miscibility; melt temperatures differ widely.", refs: ["utracki"] }
  };
  // chemically hostile pairs: one partner releases an agent that degrades the other
  IM.degradePairs = [
    { a: "PVC", b: ["POM", "PA6", "PA66", "PA12", "PET", "PBT", "PC"], note: "PVC releases HCl at processing temperature; it degrades acetals, polyamides and polyesters/PC. Not practical.", refs: ["brandrup", "fink"] }
  ];
})();
