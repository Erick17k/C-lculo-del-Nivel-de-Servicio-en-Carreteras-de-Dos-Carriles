// main.js
// hcmTables y hcmLogic embebidos para evitar problemas de CORS de módulos en protocolo file://

// Utilidades de interpolación
const MATH_UTILS = {
  clamp: function(val, min, max) {
    return Math.max(min, Math.min(max, val));
  },
  
  lerp: function(x, x0, x1, y0, y1) {
    if (x0 === x1) return y0;
    return y0 + (x - x0) * (y1 - y0) / (x1 - x0);
  },

  interpolate2D: function(x, y, xGrid, yGrid, matrix) {
    x = this.clamp(x, xGrid[0], xGrid[xGrid.length - 1]);
    y = this.clamp(y, yGrid[0], yGrid[yGrid.length - 1]);

    let r1 = 0, r2 = 0;
    for (let i = 0; i < yGrid.length - 1; i++) {
      if (y >= yGrid[i] && y <= yGrid[i+1]) {
        r1 = i;
        r2 = i + 1;
        break;
      }
    }

    let c1 = 0, c2 = 0;
    for (let j = 0; j < xGrid.length - 1; j++) {
      if (x >= xGrid[j] && x <= xGrid[j+1]) {
        c1 = j;
        c2 = j + 1;
        break;
      }
    }

    let q11 = matrix[r1][c1];
    let q21 = matrix[r1][c2]; 
    let q12 = matrix[r2][c1]; 
    let q22 = matrix[r2][c2];

    let r1_interp = this.lerp(x, xGrid[c1], xGrid[c2], q11, q21);
    let r2_interp = this.lerp(x, xGrid[c1], xGrid[c2], q12, q22);

    return this.lerp(y, yGrid[r1], yGrid[r2], r1_interp, r2_interp);
  }
};

const HCM_TABLES = {
  // Ajuste f_LS (basado en HCM 2000, Exhibit 20-5, unidades métricas km/h)
  get_fLS: function(laneW, shoulderW) {
    let r = 0;
    if (laneW < 3.0) r = 0;
    else if (laneW < 3.3) r = 1;
    else if (laneW < 3.6) r = 2;
    else r = 3;

    let c = 0;
    if (shoulderW < 0.6) c = 0;
    else if (shoulderW < 1.2) c = 1;
    else if (shoulderW < 1.8) c = 2;
    else c = 3;

    const matrix = [
      [10.3, 7.7, 5.6, 3.5], // lane < 3.0
      [8.5, 5.9, 3.8, 1.7],  // lane < 3.3
      [7.5, 4.9, 2.8, 0.7],  // lane < 3.6
      [6.8, 4.2, 2.1, 0.0]   // lane >= 3.6
    ];

    return matrix[r][c];
  },

  // Ajuste por densidad de accesos (puntos/km) (Exhibit 20-6 HCM 2000)
  get_fA: function(density) {
    if (density >= 24) return 16.0;
    
    const xGrid = [0, 6, 12, 18, 24]; 
    const yGrid = [0.0, 4.0, 8.0, 12.0, 16.0]; 
    
    for (let i = 0; i < xGrid.length - 1; i++) {
      if (density >= xGrid[i] && density <= xGrid[i+1]) {
        // Criterio de interpolación lineal exacto según HCM para variables continuas
        return MATH_UTILS.lerp(density, xGrid[i], xGrid[i+1], yGrid[i], yGrid[i+1]);
      }
    }
    return 16.0;
  },

  // Factores ATS
  get_fG_ATS: function(terrain, vp) {
    if (terrain === 'level') return 1.00; 
    if (terrain === 'rolling') {
      if (vp <= 600) return 0.71;
      if (vp <= 1200) return 0.93;
      return 0.99;
    }
    // Mountainous
    if (vp <= 600) return 0.57;
    if (vp <= 1200) return 0.85;
    return 0.99;
  },

  get_ET_ATS: function(terrain, vp) {
    if (terrain === 'level') {
      if (vp <= 600) return 1.70;
      if (vp <= 1200) return 1.20;
      return 1.10;
    }
    if (terrain === 'rolling') {
      if (vp <= 600) return 2.50;
      if (vp <= 1200) return 1.90;
      return 1.50;
    }
    // Mountainous
    if (vp <= 600) return 3.40;
    if (vp <= 1200) return 2.80;
    return 2.00;
  },

  // Factores PTSF
  get_fG_PTSF: function(terrain, vp) {
    if (terrain === 'level') return 1.00; 
    if (terrain === 'rolling') {
      if (vp <= 600) return 0.77;
      if (vp <= 1200) return 0.94;
      return 1.00;
    }
    // Mountainous
    if (vp <= 600) return 0.60;
    if (vp <= 1200) return 0.87;
    return 1.00;
  },

  get_ET_PTSF: function(terrain, vp) {
    if (terrain === 'level') {
      if (vp <= 600) return 1.10;
      if (vp <= 1200) return 1.00;
      return 1.00;
    }
    if (terrain === 'rolling') {
      if (vp <= 600) return 1.80;
      if (vp <= 1200) return 1.50;
      return 1.00;
    }
    // Mountainous
    if (vp <= 600) return 2.50;
    if (vp <= 1200) return 1.90;
    return 1.10;
  },

  getClass1_LOS: function(ats, ptsf, vp) {
    if (vp > 3200) return 'F';
    // HCM 2000 Class I thresholds
    if (ptsf <= 35 && ats > 90) return 'A';
    if (ptsf <= 50 && ats > 80) return 'B';
    if (ptsf <= 65 && ats > 70) return 'C';
    if (ptsf <= 80 && ats > 60) return 'D';
    return 'E';
  },

  getClass2_LOS: function(ptsf, vp) {
    if (vp > 3200) return 'F';
    // HCM 2000 Class II thresholds
    if (ptsf <= 40) return 'A';
    if (ptsf <= 55) return 'B';
    if (ptsf <= 70) return 'C';
    if (ptsf <= 85) return 'D';
    return 'E';
  },

  get_fnp_ATS: function(noPassing, vp) {
    const xGrid = [0, 20, 40, 60, 80, 100]; 
    const yGrid = [0, 200, 400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2400, 2600, 2800, 3000, 3200];
    const matrix = [
      [0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
      [0.0, 1.0, 2.3, 3.8, 4.2, 5.6],
      [0.0, 2.7, 4.3, 5.7, 6.3, 7.3],
      [0.0, 2.5, 3.8, 4.9, 5.5, 6.2],
      [0.0, 2.2, 3.1, 3.9, 4.3, 4.9],
      [0.0, 1.8, 2.5, 3.2, 3.6, 4.2],
      [0.0, 1.3, 2.0, 2.6, 3.0, 3.4],
      [0.0, 0.9, 1.4, 1.9, 2.3, 2.7],
      [0.0, 0.9, 1.3, 1.7, 2.1, 2.4],
      [0.0, 0.8, 1.1, 1.6, 1.8, 2.1],
      [0.0, 0.8, 1.0, 1.4, 1.6, 1.8],
      [0.0, 0.8, 1.0, 1.4, 1.5, 1.7],
      [0.0, 0.8, 1.0, 1.3, 1.5, 1.7],
      [0.0, 0.8, 1.0, 1.3, 1.4, 1.6],
      [0.0, 0.8, 1.0, 1.2, 1.3, 1.4],
      [0.0, 0.8, 0.9, 1.1, 1.1, 1.3],
      [0.0, 0.8, 0.9, 1.0, 1.0, 1.1]
    ];
    return MATH_UTILS.interpolate2D(noPassing, vp, xGrid, yGrid, matrix);
  },

  get_fd_PTSF: function(split, vp, noPassing) {
    let splitNum = Math.max(split, 100 - split);
    splitNum = MATH_UTILS.clamp(splitNum, 50, 90);
    
    const npGrid = [0, 20, 40, 60, 80, 100];
    const data = {
      50: {
        vpGrid: [0, 200, 400, 600, 800, 1400, 2000, 2600, 3200],
        matrix: [
          [0.0, 10.1, 17.2, 20.2, 21.0, 21.8],
          [0.0, 10.1, 17.2, 20.2, 21.0, 21.8],
          [0.0, 12.4, 19.0, 22.7, 23.8, 24.8],
          [0.0, 11.2, 16.0, 18.7, 19.7, 20.5],
          [0.0,  9.0, 12.3, 14.1, 14.5, 15.4],
          [0.0,  3.6,  5.5,  6.7,  7.3,  7.9],
          [0.0,  1.8,  2.9,  3.7,  4.1,  4.4],
          [0.0,  1.1,  1.6,  2.0,  2.3,  2.4],
          [0.0,  0.7,  0.9,  1.1,  1.2,  1.4]
        ]
      },
      60: {
        vpGrid: [0, 200, 400, 600, 800, 1400, 2000, 2600],
        matrix: [
          [1.6, 11.8, 17.2, 22.5, 23.1, 23.7],
          [1.6, 11.8, 17.2, 22.5, 23.1, 23.7],
          [0.5, 11.7, 16.2, 20.7, 21.5, 22.2],
          [0.0, 11.5, 15.2, 18.9, 19.8, 20.7],
          [0.0,  7.6, 10.3, 13.0, 13.7, 14.4],
          [0.0,  3.7,  5.4,  7.1,  7.6,  8.1],
          [0.0,  2.3,  3.4,  3.6,  4.0,  4.3],
          [0.0,  0.9,  1.4,  1.9,  2.1,  2.2]
        ]
      },
      70: {
        vpGrid: [0, 200, 400, 600, 800, 1400, 2000],
        matrix: [
          [2.8, 13.4, 19.1, 24.8, 25.2, 25.5],
          [2.8, 13.4, 19.1, 24.8, 25.2, 25.5],
          [1.1, 12.5, 17.3, 22.0, 22.6, 23.2],
          [0.0, 11.6, 15.4, 19.1, 20.0, 20.9],
          [0.0,  7.7, 10.5, 13.3, 14.0, 14.6],
          [0.0,  3.8,  5.6,  7.4,  7.9,  8.3],
          [0.0,  1.4,  4.9,  3.5,  3.9,  4.2]
        ]
      },
      80: {
        vpGrid: [0, 200, 400, 600, 800, 1400, 2000],
        matrix: [
          [5.1, 17.5, 24.3, 31.0, 31.3, 31.6],
          [5.1, 17.5, 24.3, 31.0, 31.3, 31.6],
          [2.5, 15.8, 21.5, 27.1, 27.6, 28.0],
          [0.0, 14.0, 18.6, 23.2, 23.9, 24.5],
          [0.0,  9.3, 12.7, 16.0, 16.5, 17.0],
          [0.0,  4.6,  6.7,  8.7,  9.1,  9.5],
          [0.0,  2.4,  3.4,  4.5,  4.7,  4.9]
        ]
      },
      90: {
        vpGrid: [0, 200, 400, 600, 800, 1400],
        matrix: [
          [5.6, 21.6, 29.4, 37.2, 37.4, 37.6],
          [5.6, 21.6, 29.4, 37.2, 37.4, 37.6],
          [2.4, 19.0, 25.6, 32.2, 32.5, 32.8],
          [0.0, 16.3, 21.8, 27.2, 27.6, 28.0],
          [0.0, 10.9, 14.8, 18.6, 19.0, 19.4],
          [0.0,  5.5,  7.8, 10.0, 10.4, 10.7]
        ]
      }
    };

    const splits = [50, 60, 70, 80, 90];
    let s1 = 50, s2 = 50;
    for (let i = 0; i < splits.length - 1; i++) {
      if (splitNum >= splits[i] && splitNum <= splits[i+1]) {
        s1 = splits[i];
        s2 = splits[i+1];
        break;
      }
    }
    
    let val1 = MATH_UTILS.interpolate2D(noPassing, vp, npGrid, data[s1].vpGrid, data[s1].matrix);
    let val2 = MATH_UTILS.interpolate2D(noPassing, vp, npGrid, data[s2].vpGrid, data[s2].matrix);

    return MATH_UTILS.lerp(splitNum, s1, s2, val1, val2);
  }
};

function calculateHCM(inputs) {
  const steps = [];
  const atsSteps = [];
  const ptsfSteps = [];
  
  const addStep = (arr, title, description, metricName, metricValue) => {
    arr.push({ title, description, metricName, metricValue });
  };

  // 1. FFS
  const f_LS = HCM_TABLES.get_fLS(inputs.laneWidth_m, inputs.shoulderWidth_m);
  const f_A = HCM_TABLES.get_fA(inputs.accessDensity_km);
  const FFS_kmh = inputs.bffs_kmh - f_LS - f_A;
  
  addStep(steps,
    "1. Velocidad de Flujo Libre (FFS)", 
    `FFS = BFFS (${inputs.bffs_kmh.toFixed(1)}) - f_LS (${f_LS.toFixed(1)}) - f_A (${f_A.toFixed(2)})`,
    "FFS",
    `${FFS_kmh.toFixed(1)} km/h`
  );

  // 2. VHD
  inputs.volume = Math.round(inputs.tpda * inputs.k30);
  addStep(steps,
    "2. Volumen Horario de Diseño (VHD)",
    `VHD = TPDA (${inputs.tpda}) × K30 (${inputs.k30})`,
    "VHD",
    `${inputs.volume} veh/h`
  );

  // 3. v_p inicial
  const vp_initial = Math.round(inputs.volume / inputs.phf);
  addStep(steps,
    "3. Tasa de Flujo Inicial (v_p inicial)", 
    `v_p inicial = VHD (${inputs.volume}) / PHF (${inputs.phf})`,
    "v_p inicial",
    `${vp_initial} veh/h`
  );

  const PT = inputs.pt / 100;

  // 4. ATS - Flujo de Análisis
  const fG_ATS = HCM_TABLES.get_fG_ATS(inputs.terrain, vp_initial);
  const ET_ATS = HCM_TABLES.get_ET_ATS(inputs.terrain, vp_initial);
  const fHV_ATS = Number((1 / (1 + PT * (ET_ATS - 1))).toFixed(2));
  const vp_ATS = Math.round(inputs.volume / (inputs.phf * fG_ATS * fHV_ATS));

  const terrainEs = inputs.terrain === 'level' ? 'Plano' : 'Ondulado';

  addStep(atsSteps,
    "1. Ajuste por Vehículos Pesados (f_HV, ATS)",
    `E_T=${ET_ATS.toFixed(2)} (Terreno ${terrainEs}, vp_i=${vp_initial}), %Cam=${inputs.pt}%<br>` + 
    `f_HV = 1 / [1 + P_T (${PT}) × (E_T (${ET_ATS.toFixed(2)}) - 1)]`,
    "f_HV (ATS)",
    `${fHV_ATS.toFixed(2)}`
  );

  addStep(atsSteps,
    "2. Tasa de Flujo de Análisis ATS (v_p, ATS)",
    `v_p = VHD (${inputs.volume}) / (PHF (${inputs.phf}) × f_G (${fG_ATS.toFixed(2)}) × f_HV (${fHV_ATS.toFixed(2)}))`,
    "v_p (ATS)",
    `${vp_ATS} pc/h`
  );

  // 5. ATS
  const fnp_ATS = HCM_TABLES.get_fnp_ATS(inputs.noPassing, vp_ATS);
  const ats_kmh_raw = FFS_kmh - 0.0125 * vp_ATS - fnp_ATS;
  const ats_kmh = Math.round(ats_kmh_raw * 10) / 10;
  addStep(atsSteps,
    "3. Velocidad Promedio de Viaje (ATS)", 
    `ATS = FFS (${FFS_kmh.toFixed(1)}) - 0.0125 × v_p (${vp_ATS}) - f_np (${fnp_ATS.toFixed(2)})`,
    "ATS",
    `${ats_kmh.toFixed(1)} km/h`
  );

  // 6. PTSF - Flujo de Análisis
  const fG_PTSF = HCM_TABLES.get_fG_PTSF(inputs.terrain, vp_initial);
  const ET_PTSF = HCM_TABLES.get_ET_PTSF(inputs.terrain, vp_initial);
  const fHV_PTSF = Number((1 / (1 + PT * (ET_PTSF - 1))).toFixed(2));
  const vp_PTSF = Math.round(inputs.volume / (inputs.phf * fG_PTSF * fHV_PTSF));

  addStep(ptsfSteps,
    "1. Ajuste por Vehículos Pesados (f_HV, PTSF)",
    `E_T=${ET_PTSF.toFixed(2)} (Terreno ${terrainEs}, vp_i=${vp_initial}), %Cam=${inputs.pt}%<br>` + 
    `f_HV = 1 / [1 + P_T (${PT}) × (E_T (${ET_PTSF.toFixed(2)}) - 1)]`,
    "f_HV (PTSF)",
    `${fHV_PTSF.toFixed(2)}`
  );

  addStep(ptsfSteps,
    "2. Tasa de Flujo de Análisis PTSF (v_p, PTSF)",
    `v_p = VHD (${inputs.volume}) / (PHF (${inputs.phf}) × f_G (${fG_PTSF.toFixed(2)}) × f_HV (${fHV_PTSF.toFixed(2)}))`,
    "v_p (PTSF)",
    `${vp_PTSF} pc/h`
  );

  // 7. PTSF
  // HCM 2000 BPTSF formula
  const bptsf = 100 * (1 - Math.exp(-0.000879 * vp_PTSF));
  // Usamos el valor de fd_PTSF (f_d/np)
  const fd_PTSF = HCM_TABLES.get_fd_PTSF(inputs.directionalSplit, vp_PTSF, inputs.noPassing);
  const ptsf = Math.min(100, Math.max(0, bptsf + fd_PTSF));
  
  addStep(ptsfSteps,
    "3. Porcentaje de Tiempo de Seguimiento (PTSF)", 
    `BPTSF = 100 × [1 - e^(-0.000879 × v_p (${vp_PTSF}))] = ${bptsf.toFixed(1)}%<br>` +
    `PTSF = BPTSF (${bptsf.toFixed(1)}) + f_d/np (${fd_PTSF.toFixed(1)})`,
    "PTSF",
    `${ptsf.toFixed(1)} %`
  );

  const vp_max = Math.max(vp_ATS, vp_PTSF);

  if (vp_max > 3200) {
    addStep(steps, "Advertencia de Capacidad", "La demanda excede la capacidad bidireccional base (3200 pc/h).", "Estado", "Sobresaturado");
    return { LOS: 'F', vp: Math.round(vp_max), ats: null, ptsf: null, steps, atsSteps, ptsfSteps };
  }

  // 8. LOS
  let LOS = '';
  let finalStep = null;
  if (inputs.highwayClass === 'I') {
    LOS = HCM_TABLES.getClass1_LOS(ats_kmh, ptsf, vp_max);
    finalStep = { title: "Nivel de Servicio Final (Clase I)", description: `Con ATS=${ats_kmh.toFixed(1)} km/h y PTSF=${ptsf.toFixed(1)}%`, metricName: "LOS", metricValue: LOS };
  } else if (inputs.highwayClass === 'II') {
    LOS = HCM_TABLES.getClass2_LOS(ptsf, vp_max);
    finalStep = { title: "Nivel de Servicio Final (Clase II)", description: `Basado en PTSF=${ptsf.toFixed(1)}%`, metricName: "LOS", metricValue: LOS };
  }

  return {
    LOS,
    vp: Math.round(vp_max),
    ats: ats_kmh.toFixed(1),
    ptsf: ptsf.toFixed(1),
    steps,
    atsSteps,
    ptsfSteps,
    finalStep
  };
}

// DOM Setup
document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('hcm-form');
  const resultsContent = document.getElementById('results-content');
  
  const els = {
    highwayClass: document.getElementById('highway-class'),
    terrain: document.getElementById('terrain'),
    bffs: document.getElementById('bffs'),
    laneWidth: document.getElementById('lane-width'),
    shoulderWidth: document.getElementById('shoulder-width'),
    accessDensity: document.getElementById('access-density'),
    noPassing: document.getElementById('no-passing'),
    tpda: document.getElementById('tpda'),
    k30: document.getElementById('k30'),
    directionalSplit: document.getElementById('directional-split'),
    phf: document.getElementById('phf'),
    pt: document.getElementById('pt')
  };

  // Permitir punto y coma reemplazando dinámicamente
  document.querySelectorAll('.num-input').forEach(input => {
    input.addEventListener('input', function(e) {
      let val = this.value.replace(/,/g, '.');
      val = val.replace(/[^0-9.]/g, ''); // Solo números y puntos
      // Evitar múltiples puntos
      const parts = val.split('.');
      if (parts.length > 2) {
        val = parts[0] + '.' + parts.slice(1).join('');
      }
      this.value = val;
      this.setCustomValidity(''); // Reset custom validation
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault(); 
    
    // Validación manual de min y max para los campos numéricos de texto
    let isValid = true;
    document.querySelectorAll('.num-input').forEach(input => {
      const val = parseFloat(input.value);
      if (isNaN(val)) return; // el atributo required se encarga de los vacíos
      
      const minStr = input.getAttribute('min');
      const maxStr = input.getAttribute('max');
      
      if (minStr !== null && val < parseFloat(minStr)) {
        input.setCustomValidity('El valor debe ser mayor o igual a ' + minStr);
        input.reportValidity();
        isValid = false;
      }
      if (maxStr !== null && val > parseFloat(maxStr)) {
        input.setCustomValidity('El valor debe ser menor o igual a ' + maxStr);
        input.reportValidity();
        isValid = false;
      }
    });

    if (!isValid) return;
    
    const inputs = {
      highwayClass: els.highwayClass.value,
      terrain: els.terrain.value,
      bffs_kmh: parseFloat(els.bffs.value),
      laneWidth_m: parseFloat(els.laneWidth.value),
      shoulderWidth_m: parseFloat(els.shoulderWidth.value),
      accessDensity_km: parseFloat(els.accessDensity.value),
      noPassing: parseFloat(els.noPassing.value),
      tpda: parseFloat(els.tpda.value),
      k30: parseFloat(els.k30.value),
      directionalSplit: parseFloat(els.directionalSplit.value),
      phf: parseFloat(els.phf.value),
      pt: parseFloat(els.pt.value)
    };

    const results = calculateHCM(inputs);
    renderResults(results);
  });

  function renderResults(res) {
    resultsContent.classList.remove('empty');
    const losClass = res.LOS ? `los-${res.LOS.toLowerCase()}` : '';

    let html = `
      <div class="los-result-card fade-in">
        <h3 style="color: #94a3b8; font-weight: 500; font-size: 1.1rem">Nivel de Servicio Final (LOS)</h3>
        <div class="los-grade ${losClass}">${res.LOS}</div>
        
        <div style="display: flex; justify-content: center; gap: 2rem; margin-top: 1.5rem; text-align: left">
          ${res.ptsf !== null ? `
          <div>
            <div style="font-size: 0.8rem; color: #94a3b8">PTSF</div>
            <div style="font-size: 1.25rem; font-weight: 700">${res.ptsf}%</div>
          </div>` : ''}
          
          ${res.ats !== null ? `
          <div>
            <div style="font-size: 0.8rem; color: #94a3b8">ATS</div>
            <div style="font-size: 1.25rem; font-weight: 700">${res.ats} km/h</div>
          </div>` : ''}
          
          <div>
            <div style="font-size: 0.8rem; color: #94a3b8">VP (Flujo Max)</div>
            <div style="font-size: 1.25rem; font-weight: 700">${res.vp} pc/h</div>
          </div>
        </div>
      </div>

      <div class="step-by-step fade-in" style="animation-delay: 0.1s">
        <h3 style="color: #94a3b8; font-family: 'Outfit'; font-size: 1.2rem; margin-bottom: 0.5rem">Memoria de Cálculo</h3>
    `;

    res.steps.forEach((step, idx) => {
      html += `
        <div class="step-card" style="animation-delay: ${0.15 + (idx * 0.05)}s">
          <h3>${step.title}</h3>
          <p>${step.description}</p>
          <div class="metric">
            <span>${step.metricName}:</span>
            <span>${step.metricValue}</span>
          </div>
        </div>
      `;
    });

    html += `
      </div>
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin-top: 1.5rem;">
        <div>
          <h2 style="color: #38bdf8; font-size: 1.1rem; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin-bottom: 1rem; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 0.5rem;">CÁLCULO DE ATS</h2>
          <div style="display: flex; flex-direction: column; gap: 1rem;">
    `;
    
    res.atsSteps.forEach((step) => {
      html += `
        <div class="step-card" style="border-left-color: #38bdf8;">
          <h3>${step.title}</h3>
          <p>${step.description}</p>
          <div class="metric">
            <span>${step.metricName}:</span>
            <span>${step.metricValue}</span>
          </div>
        </div>
      `;
    });

    html += `
          </div>
        </div>
        <div>
          <h2 style="color: #10b981; font-size: 1.1rem; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin-bottom: 1rem; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 0.5rem;">CÁLCULO DE PTSF</h2>
          <div style="display: flex; flex-direction: column; gap: 1rem;">
    `;

    res.ptsfSteps.forEach((step) => {
      html += `
        <div class="step-card" style="border-left-color: #10b981;">
          <h3>${step.title}</h3>
          <p>${step.description}</p>
          <div class="metric">
            <span>${step.metricName}:</span>
            <span>${step.metricValue}</span>
          </div>
        </div>
      `;
    });

    html += `
          </div>
        </div>
      </div>
    `;

    if (res.finalStep) {
      html += `
        <div style="margin-top: 2rem;">
          <h2 style="color: #f59e0b; font-size: 1.1rem; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin-bottom: 1rem; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 0.5rem;">CONCLUSIÓN</h2>
          <div class="step-card" style="border-left-color: #f59e0b;">
            <h3>${res.finalStep.title}</h3>
            <p>${res.finalStep.description}</p>
            <div class="metric">
              <span>${res.finalStep.metricName}:</span>
              <span style="color: #f59e0b; font-size: 1.5rem;">${res.finalStep.metricValue}</span>
            </div>
          </div>
        </div>
      `;
    }
    
    resultsContent.innerHTML = html;
  }
});
