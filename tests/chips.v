// The chips of docs/netlist.js for simulation, with typical delays in ns at 5 V. `F` stretches them.
`timescale 1ns/100ps
`ifndef F
`define F 1.0
`endif
`define D(ns) #((ns) * `F)
// The clocks are undefined for an instant at the start: `ON` skips those edges.
`ifndef SEED
`define SEED 0
`endif
`define ON ($realtime > 150)
module ff(input clk, pre_n, clr_n, d, output q, q_n);
  reg r; initial r = $random >> `SEED; assign `D(14) q = r; assign `D(14) q_n = !r;
  always @(posedge clk or negedge pre_n or negedge clr_n) if (!clr_n) r <= 0; else if (!pre_n) r <= 1; else if (`ON) r <= d;
endmodule
module hc74(input c1, p1, r1, d1, c2, p2, r2, d2, output q1, n1, q2, n2);
  ff a(c1, p1, r1, d1, q1, n1); ff b(c2, p2, r2, d2, q2, n2);
endmodule
module hc175(input c, r, d1, d2, d3, d4, output q1, n1, q2, n2, q3, n3, q4, n4);
  ff a(c, 1'b1, r, d1, q1, n1); ff b(c, 1'b1, r, d2, q2, n2); ff e(c, 1'b1, r, d3, q3, n3); ff f(c, 1'b1, r, d4, q4, n4);
endmodule
module hc139(input g1, a1, b1, g2, a2, b2, output y0, y1, y2, y3, z0, z1, z2, z3);
  assign `D(14) {y3, y2, y1, y0} = g1 ? 4'hf : ~(4'd1 << {b1, a1});
  assign `D(14) {z3, z2, z1, z0} = g2 ? 4'hf : ~(4'd1 << {b2, a2});
endmodule
module hc151(input d0, d1, d2, d3, d4, d5, d6, d7, a, b, c, g, output y, w);
  wire [7:0] d = {d7, d6, d5, d4, d3, d2, d1, d0}; assign `D(17) y = !g & d[{c, b, a}]; assign `D(17) w = !(!g & d[{c, b, a}]);
endmodule
module hc251(input d0, d1, d2, d3, d4, d5, d6, d7, a, b, c, oe, output y, w);
  wire [7:0] d = {d7, d6, d5, d4, d3, d2, d1, d0}; assign `D(17) y = oe ? 1'bz : d[{c, b, a}]; assign `D(17) w = oe ? 1'bz : !d[{c, b, a}];
endmodule
module hc4040(input clk, clr, output q1, q2, q3, q4, q5, q6, q7, q8, q9, q10, q11, q12);   // it ripples
  reg [11:0] n; initial n = $random >> `SEED;
  wire [11:0] q; assign {q12, q11, q10, q9, q8, q7, q6, q5, q4, q3, q2, q1} = q;
  assign `D(14) q[0] = n[0]; always @(negedge clk or posedge clr) if (clr) n[0] <= 0; else if (`ON) n[0] <= !n[0];
  genvar i; generate for (i = 1; i < 12; i = i + 1) begin
    assign `D(6) q[i] = n[i]; always @(negedge q[i - 1] or posedge clr) if (clr) n[i] <= 0; else if (`ON) n[i] <= !n[i];
  end endgenerate
endmodule
module hc153(input a0, a1, a2, a3, b0, b1, b2, b3, a, b, g1, g2, output y1, y2);
  wire [3:0] p = {a3, a2, a1, a0}, q = {b3, b2, b1, b0}; assign `D(15) y1 = !g1 & p[{b, a}]; assign `D(15) y2 = !g2 & q[{b, a}];
endmodule
module hc157(input a1, b1, a2, b2, a3, b3, a4, b4, s, g, output y1, y2, y3, y4);
  assign `D(12) {y1, y2, y3, y4} = g ? 4'd0 : s ? {b1, b2, b3, b4} : {a1, a2, a3, a4};
endmodule
module hc161(input clk, clr, load, p, t, a, b, c, d, output qa, qb, qc, qd, rco);
  reg [3:0] n; initial n = $random >> `SEED; assign `D(18) {qd, qc, qb, qa} = n; assign `D(20) rco = n == 15 && t;
  always @(posedge clk or negedge clr) if (!clr) n <= 0; else if (!`ON); else if (!load) n <= {d, c, b, a}; else if (p & t) n <= n + 4'd1;
endmodule
module hc283(input a1, b1, a2, b2, a3, b3, a4, b4, c0, output s1, s2, s3, s4, c4);
  assign `D(20) {c4, s4, s3, s2, s1} = {a4, a3, a2, a1} + {b4, b3, b2, b1} + c0;
endmodule
module hc574(input d1, d2, d3, d4, d5, d6, d7, d8, clk, oe, output q1, q2, q3, q4, q5, q6, q7, q8);
  reg [7:0] r; initial r = $random; always @(posedge clk) r <= {d1, d2, d3, d4, d5, d6, d7, d8};
  assign `D(14) {q1, q2, q3, q4, q5, q6, q7, q8} = oe ? 8'bz : r;
endmodule
module hc377(input clk, e, d0, d1, d2, d3, d4, d5, d6, d7, output q0, q1, q2, q3, q4, q5, q6, q7);
  reg [7:0] r; initial r = $random; always @(posedge clk) if (!e) r <= {d7, d6, d5, d4, d3, d2, d1, d0};
  assign `D(14) {q7, q6, q5, q4, q3, q2, q1, q0} = r;
endmodule
module hc40103(input cp, mr, te, pl, pe, p0, p1, p2, p3, p4, p5, p6, p7, output tc);
  reg [7:0] n; initial n = $random; wire [7:0] p = {p7, p6, p5, p4, p3, p2, p1, p0};
  assign `D(25) tc = !(n == 0 && !te);
  always @(posedge cp or negedge mr or negedge pl) if (!mr) n <= 255; else if (!pl) n <= p; else if (!pe) n <= p; else if (!te) n <= n - 8'd1;
endmodule
module hc595(input ser, srclk, srclr, rclk, oe, output qa, qb, qc, qd, qe, qf, qg, qh, qs);
  reg [7:0] s, r; initial begin s = $random; r = $random; end
  always @(posedge srclk or negedge srclr) if (!srclr) s <= 0; else s <= {s[6:0], ser};
  always @(posedge rclk) r <= s;
  assign `D(15) {qh, qg, qf, qe, qd, qc, qb, qa} = oe ? 8'bz : r; assign `D(16) qs = s[7];
endmodule
module memory #(parameter BITS = 16, NS = 15, OE = 8) (input [BITS-1:0] a, inout [7:0] d, input ce_n, ce, oe_n, we_n);
  reg [7:0] m [0:(1 << BITS) - 1];
  wire [7:0] found; wire on;
  assign #(NS) found = m[a];
  assign #(OE) on = !ce_n && ce && !oe_n && we_n;
  assign d = on ? found : 8'bz;
  always @(posedge we_n) if (!ce_n && ce) m[a] <= d;
endmodule
