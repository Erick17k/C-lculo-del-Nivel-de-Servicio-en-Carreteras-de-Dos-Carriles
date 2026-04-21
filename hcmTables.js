// hcmTables.js - Datos y tablas empíricas del HCM 6ta Edición (Aproximaciones para segmento de 2 sentidos)

export const HCM_TABLES = {
  // Ajuste por ancho de carril y berma (mph) - Simplificado f_LS
  // HCM combine f_LS = f_LW + f_LC. Aquí aproximamos la tabla combinada o las reglas analíticas.
  get_fLS: function(laneW, shoulderW) {
    let fLW = 0;
    if (laneW >= 12) fLW = 0;
    else if (laneW >= 11) fLW = 1.9;
    else if (laneW >= 10) fLW = 6.6;
    else fLW = 11.2;

    let fLC = 0;
    // Approximating lateral clearance adjustment based on shoulder width
    if (shoulderW >= 6) fLC = 0;
    else if (shoulderW >= 4) fLC = 0.9;
    else if (shoulderW >= 2) fLC = 1.8;
    else fLC = 3.0;

    return fLW + fLC;
  },

  // Ajuste por densidad de accesos (mph)
  // f_A = 0.25 * access_density (aproximado, según HCM)
  get_fA: function(density) {
    return Math.min(density * 0.25, 10.0);
  },

  // Equivalentes de vehículos pesados para terreno en segmento bidireccional
  get_HeavyVehiclesEquivalents: function(terrain) {
    if (terrain === 'level') {
      return { ET: 1.5, ER: 1.2 };
    } else if (terrain === 'rolling') {
      return { ET: 2.5, ER: 2.0 };
    }
    // Default / Mountainous (aproximado)
    return { ET: 4.5, ER: 4.0 };
  },

  // Factor de ajuste por grade (v_p divisor)
  get_fG: function(terrain) {
    // Para simplificar análisis genéricos, fG es 1.0 en Level/Rolling bidireccional sin grado específico
    return 1.0; 
  },

  // Fronteras de Nivel de Servicio (LOS) para Clase I
  // ATS > 55 y PTSF <= 35 -> A
  // ATS > 50 y PTSF <= 50 -> B
  // ATS > 45 y PTSF <= 65 -> C
  // ATS > 40 y PTSF <= 80 -> D
  // ATS <= 40 y PTSF > 80 -> E
  getClass1_LOS: function(ats, ptsf, vp) {
    if (vp > 3200) return 'F';
    if (ats > 55 && ptsf <= 35) return 'A';
    if (ats > 50 && ptsf <= 50) return 'B';
    if (ats > 45 && ptsf <= 65) return 'C';
    if (ats > 40 && ptsf <= 80) return 'D';
    return 'E';
  },

  // Fronteras para Clase II
  // PTSF <= 40 -> A
  // PTSF <= 55 -> B
  // PTSF <= 70 -> C
  // PTSF <= 85 -> D
  // PTSF > 85 -> E
  getClass2_LOS: function(ptsf, vp) {
    if (vp > 3200) return 'F';
    if (ptsf <= 40) return 'A';
    if (ptsf <= 55) return 'B';
    if (ptsf <= 70) return 'C';
    if (ptsf <= 85) return 'D';
    return 'E';
  },

  // Fronteras para Clase III (Recreacionales - basados en % FFS)
  // PFFS > 91.7 -> A
  // PFFS > 83.3 -> B
  // PFFS > 75.0 -> C
  // PFFS > 66.7 -> D
  // PFFS <= 66.7 -> E
  getClass3_LOS: function(pffs, vp) {
    if (vp > 3200) return 'F';
    if (pffs > 91.7) return 'A';
    if (pffs > 83.3) return 'B';
    if (pffs > 75.0) return 'C';
    if (pffs > 66.7) return 'D';
    return 'E';
  },

  // Base Percent Time Spent Following (BPTSF) coefficients
  // BPTSF = 100 * (1 - exp(a * vp^b))
  get_BPTSF_Coeffs: function() {
    return { a: -0.0014, b: 0.979 }; // Valores estadísticos aproximados HCM
  },

  // Ajuste direccional para f_d en PTSF y f_np para ATS (Simplificado basado en % Zonas No Rebase)
  get_fnp_ATS: function(noPassingPct, vp) {
    // Ejemplo de superficie de respuesta simplificada
    let fnp = (noPassingPct / 100) * 1.5; 
    if (vp > 2000) fnp = 0.5; // Efecto disminuye con alto volumen
    return fnp;
  },

  get_fd_PTSF: function(split, vp) {
    // fd adjustment para direccionalidad
    // 50/50 split -> fd is ~ 0 for combined. 
    // This is highly complex in tables, we'll use a functional approximation
    // Higher imbalance (e.g. 90/10) reduces total PTSF slightly compared to 50/50
    let imbalance = (split - 50) / 100; // 0 to 0.4
    return (imbalance * 12); // Resta hasta 4.8 puntos
  }
};
