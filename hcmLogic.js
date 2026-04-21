import { HCM_TABLES } from './hcmTables.js';

/**
 * Realiza el cálculo del HCM 6ta Edición para carreteras de 2 carriles.
 * @param {Object} inputs Parámetros proporcionados por la UI.
 * @returns {Object} Objeto con resultados finales y un arreglo log de pasos.
 */
export function calculateHCM(inputs) {
  const steps = [];
  
  const addStep = (title, description, metricName, metricValue) => {
    steps.push({ title, description, metricName, metricValue });
  };

  // 1. Calcular f_HV (Ajuste por Vehículos Pesados)
  const eq = HCM_TABLES.get_HeavyVehiclesEquivalents(inputs.terrain);
  const PT = inputs.pt / 100;
  const PRV = inputs.prv / 100;
  
  // fHV = 1 / (1 + P_T(E_T - 1) + P_R(E_R - 1))
  const fHV = 1 / (1 + PT * (eq.ET - 1) + PRV * (eq.ER - 1));
  addStep(
    "1. Ajuste por Vehículos Pesados (f_HV)", 
    `Calculado usando E_T=${eq.ET} y E_R=${eq.ER} para terreno ${inputs.terrain}. % Camiones=${inputs.pt}%, % RVs=${inputs.prv}%`,
    "f_HV",
    fHV.toFixed(3)
  );

  // 2. Determinar Free-Flow Speed (FFS)
  const f_LS = HCM_TABLES.get_fLS(inputs.laneWidth, inputs.shoulderWidth);
  const f_A = HCM_TABLES.get_fA(inputs.accessDensity);
  
  const FFS = inputs.bffs - f_LS - f_A;
  addStep(
    "2. Velocidad de Flujo Libre (FFS)", 
    `FFS = BFFS (${inputs.bffs}) - f_LS (${f_LS.toFixed(1)}) - f_A (${f_A.toFixed(1)})`,
    "FFS",
    `${FFS.toFixed(1)} mi/h`
  );

  // 3. Tasa de Flujo Equivalente (v_p) en pc/h
  const fG = HCM_TABLES.get_fG(inputs.terrain);
  const vp = inputs.volume / (inputs.phf * fG * fHV);
  addStep(
    "3. Tasa de Flujo de Análisis (v_p)", 
    `v_p = Vol (${inputs.volume}) / [PHF (${inputs.phf}) × f_G (${fG}) × f_HV (${fHV.toFixed(3)})]`,
    "v_p",
    `${Math.round(vp)} pc/h`
  );

  // Verificación de Capacidad Base
  if (vp > 3200) {
    addStep("Advertencia de Capacidad", "La demanda excede la capacidad bidireccional base (3200 pc/h).", "Estado", "Sobresaturado");
    return { LOS: 'F', vp: vp, ats: null, ptsf: null, steps };
  }

  // 4. Parámetros de Servicio (ATS, PTSF, PFFS)
  
  // -- A. Cálculo de ATS (Average Travel Speed)
  const fnp_ATS = HCM_TABLES.get_fnp_ATS(inputs.noPassing, vp);
  const ats = FFS - 0.00776 * vp - fnp_ATS;
  addStep(
    "4a. Average Travel Speed (ATS)", 
    `ATS = FFS (${FFS.toFixed(1)}) - 0.00776 × v_p - f_np(${fnp_ATS.toFixed(2)})`,
    "ATS",
    `${ats.toFixed(1)} mi/h`
  );

  // -- B. Cálculo de PTSF (Percent Time Spent Following)
  const coeffs = HCM_TABLES.get_BPTSF_Coeffs();
  const bptsf = 100 * (1 - Math.exp(coeffs.a * Math.pow(vp, coeffs.b)));
  const fd_PTSF = HCM_TABLES.get_fd_PTSF(inputs.directionalSplit, vp);
  // PTSF cap at 100%
  const ptsf = Math.min(100, Math.max(0, bptsf - fd_PTSF));
  
  addStep(
    "4b. Percent Time Spent Following (PTSF)", 
    `PTSF = BPTSF (${bptsf.toFixed(1)}%) ajustado por distrib. direccional (${fd_PTSF.toFixed(1)})`,
    "PTSF",
    `${ptsf.toFixed(1)} %`
  );

  // -- C. Cálculo de PFFS (Percent of Free Flow Speed) para Clase III
  const pffs = (ats / FFS) * 100;
  
  // 5. Determinación del Nivel de Servicio (LOS)
  let LOS = '';
  
  if (inputs.highwayClass === 'I') {
    LOS = HCM_TABLES.getClass1_LOS(ats, ptsf, vp);
    addStep(
      "5. Nivel de Servicio (LOS) - Clase I", 
      `Basado en métricas combinadas ATS > frontera y PTSF <= frontera para Clase I.`,
      "LOS Final",
      LOS
    );
  } else if (inputs.highwayClass === 'II') {
    LOS = HCM_TABLES.getClass2_LOS(ptsf, vp);
    addStep(
      "5. Nivel de Servicio (LOS) - Clase II", 
      `Basado exclusivamente en PTSF <= frontera para Clase II.`,
      "LOS Final",
      LOS
    );
  } else if (inputs.highwayClass === 'III') {
    LOS = HCM_TABLES.getClass3_LOS(pffs, vp);
    addStep(
      "5. Nivel de Servicio (LOS) - Clase III", 
      `Para vías de desarrollo / recreacionales. Basado en PFFS (${pffs.toFixed(1)}%).`,
      "LOS Final",
      LOS
    );
  }

  return {
    LOS,
    vp: Math.round(vp),
    ats: ats.toFixed(1),
    ptsf: ptsf.toFixed(1),
    pffs: pffs.toFixed(1),
    ffs: FFS.toFixed(1),
    highwayClass: inputs.highwayClass,
    steps
  };
}
