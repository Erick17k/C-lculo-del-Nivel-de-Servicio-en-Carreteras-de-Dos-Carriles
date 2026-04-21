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

const get_fLS = function(laneW, shoulderW) {
    const laneGrid = [2.7, 3.0, 3.3, 3.6]; 
    const shoulderGrid = [0.0, 0.6, 1.2, 1.8]; 
    
    const matrix = [
      [10.3, 7.7, 5.6, 3.5], 
      [8.5, 5.9, 3.8, 1.7],  
      [7.5, 4.9, 2.8, 0.7],  
      [6.8, 4.2, 2.1, 0.0]   
    ];

    return MATH_UTILS.interpolate2D(shoulderW, laneW, shoulderGrid, laneGrid, matrix);
};

console.log("3.6, 1.8 (expect 0.0):", get_fLS(3.6, 1.8));
console.log("2.7, 0.0 (expect 10.3):", get_fLS(2.7, 0.0));
console.log("3.15, 0.9 (mid of 3.0-3.3, 0.6-1.2):", get_fLS(3.15, 0.9));
console.log("3.65, 1.8 (expect 0.0, clamped):", get_fLS(3.65, 1.8));
console.log("2.0, 0.0 (expect 10.3, clamped):", get_fLS(2.0, 0.0));
