// The chips of docs/netlist.js for simulation. Their delays, in ns, come from tests/timing.js; `F`
// stretches them. A register whose data moved too close to its clock reports it: EARLY or LATE.
`timescale 1ns/100ps
`ifndef F
`define F 1.0
`endif
`define T(ns) #((ns) * `F)
`define MORE(a, b) #(((a) > (b) ? (a) - (b) : 0) * `F)
// The clocks are undefined for an instant at the start: `ON` skips those edges.
`ifndef SEED
`define SEED 0
`endif
`define ON ($realtime > 150)
// Watches that `d` is still from SU before the clock to H after it
module watch #(parameter W = 1, SU = 0.0, H = 0.0) (input clk, use_it, input [W-1:0] d);
  real moved = 0, edge_at = 0; reg used = 0;
  always @(d) begin moved = $realtime;
    if (used && $realtime > 3000 && $realtime - edge_at < H * `F) $display("LATE %m %0.1f", H * `F - ($realtime - edge_at)); end
  always @(posedge clk) begin edge_at = $realtime; used = use_it;
    if (use_it && $realtime > 3000 && $realtime - moved < SU * `F) $display("EARLY %m %0.1f", SU * `F - ($realtime - moved)); end
endmodule
// The outputs take D from the data and SEL from the select inputs
module pick8 #(parameter D = 1.0, SEL = 1.0) (input [7:0] d, input [2:0] s, output y);
  wire [7:0] dd; wire [2:0] ss; assign `MORE(D, SEL) dd = d; assign `MORE(SEL, D) ss = s;
  assign #((D < SEL ? D : SEL) * `F) y = dd[ss];
endmodule
module ff #(parameter CQ = 1.0, SU = 0.0, H = 0.0) (input clk, pre_n, clr_n, d, output q, q_n);
  reg r; initial r = $random >> `SEED; assign `T(CQ) q = r; assign `T(CQ) q_n = !r;
  watch #(1, SU, H) w(clk, pre_n & clr_n, d);
  always @(posedge clk or negedge pre_n or negedge clr_n) if (!clr_n) r <= 0; else if (!pre_n) r <= 1; else if (`ON) r <= d;
endmodule
module hc74 #(parameter CQ = 1.0, SU = 0.0, H = 0.0) (input c1, p1, r1, d1, c2, p2, r2, d2, output q1, n1, q2, n2);
  ff #(CQ, SU, H) a(c1, p1, r1, d1, q1, n1); ff #(CQ, SU, H) b(c2, p2, r2, d2, q2, n2);
endmodule
module hc175 #(parameter CQ = 1.0, SU = 0.0, H = 0.0) (input c, r, d1, d2, d3, d4, output q1, n1, q2, n2, q3, n3, q4, n4);
  ff #(CQ, SU, H) a(c, 1'b1, r, d1, q1, n1); ff #(CQ, SU, H) b(c, 1'b1, r, d2, q2, n2);
  ff #(CQ, SU, H) e(c, 1'b1, r, d3, q3, n3); ff #(CQ, SU, H) f(c, 1'b1, r, d4, q4, n4);
endmodule
module half139 #(parameter D = 1.0, SEL = 1.0) (input g, a, b, output [3:0] y);
  wire gg; wire [1:0] s; assign `MORE(D, SEL) gg = g; assign `MORE(SEL, D) s = {b, a};
  assign #((D < SEL ? D : SEL) * `F) y = gg ? 4'hf : ~(4'd1 << s);
endmodule
module hc139 #(parameter D = 1.0, SEL = 1.0) (input g1, a1, b1, g2, a2, b2, output y0, y1, y2, y3, z0, z1, z2, z3);
  half139 #(D, SEL) p(g1, a1, b1, {y3, y2, y1, y0}); half139 #(D, SEL) q(g2, a2, b2, {z3, z2, z1, z0});
endmodule
module hc151 #(parameter D = 1.0, SEL = 1.0) (input d0, d1, d2, d3, d4, d5, d6, d7, a, b, c, g, output y, w);
  wire v; pick8 #(D, SEL) p({d7, d6, d5, d4, d3, d2, d1, d0}, {c, b, a}, v); assign y = !g & v; assign w = !y;
endmodule
module hc245 #(parameter D = 1.0, EN = 1.0, DIS = 1.0) (input a1, a2, a3, a4, a5, a6, a7, a8, dir, oe, output b1, b2, b3, b4, b5, b6, b7, b8);   // only from A to B
  wire [7:0] v; assign `T(D) v = {a1, a2, a3, a4, a5, a6, a7, a8};
  wire on; assign #(EN * `F, DIS * `F) on = !oe && dir; assign {b1, b2, b3, b4, b5, b6, b7, b8} = on ? v : 8'bz;
endmodule
module hc4040 #(parameter CQ = 1.0, NEXT = 1.0, CLR = 1.0) (input clk, clr, output q1, q2, q3, q4, q5, q6, q7, q8, q9, q10, q11, q12);   // it ripples
  reg [11:0] n; initial n = $random >> `SEED;
  wire [11:0] q; assign {q12, q11, q10, q9, q8, q7, q6, q5, q4, q3, q2, q1} = q;
  wire clear; assign `MORE(CLR, CQ) clear = clr;
  assign `T(CQ) q[0] = n[0]; always @(negedge clk or posedge clear) if (clear) n[0] <= 0; else if (`ON) n[0] <= !n[0];
  genvar i; generate for (i = 1; i < 12; i = i + 1) begin
    assign `T(NEXT) q[i] = n[i]; always @(negedge q[i - 1] or posedge clear) if (clear) n[i] <= 0; else if (`ON) n[i] <= !n[i];
  end endgenerate
endmodule
module hc153 #(parameter D = 1.0, SEL = 1.0) (input a0, a1, a2, a3, b0, b1, b2, b3, a, b, g1, g2, output y1, y2);
  wire u, v; pick8 #(D, SEL) p({4'd0, a3, a2, a1, a0}, {1'b0, b, a}, u); pick8 #(D, SEL) q({4'd0, b3, b2, b1, b0}, {1'b0, b, a}, v);
  assign y1 = !g1 & u; assign y2 = !g2 & v;
endmodule
module hc157 #(parameter D = 1.0, SEL = 1.0) (input a1, b1, a2, b2, a3, b3, a4, b4, s, g, output y1, y2, y3, y4);
  wire [4:0] p; wire [3:0] q; wire t; assign `MORE(D, SEL) {p[3:0], q} = {a1, a2, a3, a4, b1, b2, b3, b4}; assign `MORE(SEL, D) {t, p[4]} = {s, g};
  assign #((D < SEL ? D : SEL) * `F) {y1, y2, y3, y4} = p[4] ? 4'd0 : t ? q : p[3:0];
endmodule
module hc161 #(parameter CQ = 1.0, RCO = 1.0, SEL = 1.0, SU = 0.0) (input clk, clr, load, p, t, a, b, c, d, output qa, qb, qc, qd, rco);
  reg [3:0] n; initial n = $random >> `SEED; assign `T(CQ) {qd, qc, qb, qa} = n;
  wire top; assign `MORE(RCO, SEL) top = (n == 15); assign `T(SEL) rco = top && t;
  watch #(3, SU, 0.0) w(clk, clr, {load, p, t});
  always @(posedge clk or negedge clr) if (!clr) n <= 0; else if (!`ON); else if (!load) n <= {d, c, b, a}; else if (p & t) n <= n + 4'd1;
endmodule
module hc283 #(parameter D = 1.0) (input a1, b1, a2, b2, a3, b3, a4, b4, c0, output s1, s2, s3, s4, c4);
  assign `T(D) {c4, s4, s3, s2, s1} = {a4, a3, a2, a1} + {b4, b3, b2, b1} + c0;
endmodule
module hc574 #(parameter CQ = 1.0, EN = 1.0, DIS = 1.0, SU = 0.0, H = 0.0) (input d1, d2, d3, d4, d5, d6, d7, d8, clk, oe, output q1, q2, q3, q4, q5, q6, q7, q8);
  wire [7:0] d = {d1, d2, d3, d4, d5, d6, d7, d8}; wire [7:0] v; reg [7:0] r; initial r = $random; always @(posedge clk) r <= d;
  watch #(8, SU, H) w(clk, 1'b1, d);
  wire on; assign `T(CQ) v = r; assign #(EN * `F, DIS * `F) on = !oe; assign {q1, q2, q3, q4, q5, q6, q7, q8} = on ? v : 8'bz;
endmodule
module hc377 #(parameter CQ = 1.0, SU = 0.0, H = 0.0) (input clk, e, d0, d1, d2, d3, d4, d5, d6, d7, output q0, q1, q2, q3, q4, q5, q6, q7);
  wire [7:0] d = {d7, d6, d5, d4, d3, d2, d1, d0}; reg [7:0] r; initial r = $random; always @(posedge clk) if (!e) r <= d;
  watch #(8, SU, H) w(clk, !e, d); watch #(1, SU, H) x(clk, 1'b1, e);
  assign `T(CQ) {q7, q6, q5, q4, q3, q2, q1, q0} = r;
endmodule
module hc40103 #(parameter D = 1.0, SU = 0.0) (input cp, mr, te, pl, pe, p0, p1, p2, p3, p4, p5, p6, p7, output tc);
  reg [7:0] n; initial n = $random; wire [7:0] p = {p7, p6, p5, p4, p3, p2, p1, p0};
  assign `T(D) tc = !(n == 0 && !te); watch #(1, SU, 0.0) w(cp, 1'b1, pe);
  always @(posedge cp or negedge mr or negedge pl) if (!mr) n <= 255; else if (!pl) n <= p; else if (!pe) n <= p; else if (!te) n <= n - 8'd1;
endmodule
module hc595 #(parameter CQ = 1.0, QS = 1.0, EN = 1.0, DIS = 1.0, SU = 0.0, SR = 0.0) (input ser, srclk, srclr, rclk, oe, output qa, qb, qc, qd, qe, qf, qg, qh, qs);
  reg [7:0] s, r; wire [7:0] v; initial begin s = $random; r = $random; end
  always @(posedge srclk or negedge srclr) if (!srclr) s <= 0; else s <= {s[6:0], ser};
  always @(posedge rclk) r <= s;
  watch #(1, SU, 0.0) w(srclk, srclr, ser); watch #(8, SR, 0.0) x(rclk, 1'b1, s);
  wire on; assign `T(CQ) v = r; assign #(EN * `F, DIS * `F) on = !oe; assign {qh, qg, qf, qe, qd, qc, qb, qa} = on ? v : 8'bz; assign `T(QS) qs = s[7];
endmodule
module memory #(parameter BITS = 16, NS = 15, OE = 8, OFF = 8) (input [BITS-1:0] a, inout [7:0] d, input ce_n, ce, oe_n, we_n);
  reg [7:0] m [0:(1 << BITS) - 1];
  wire [7:0] found; wire on;
  assign #(NS) found = m[a];
  assign #(OE, OFF) on = !ce_n && ce && !oe_n && we_n;
  assign d = on ? found : 8'bz;
  real low = 0, moved = 0;   // a write needs its address still, and 45 ns
  always @(a) begin moved = $realtime; if ($realtime > 3000 && !we_n && !ce_n && ce) $display("EARLY %m.address_moved 1.0"); end
  always @(negedge we_n) begin low = $realtime; if ($realtime > 3000 && !ce_n && ce && $realtime - moved < 0.1) $display("EARLY %m.address_late 1.0"); end
  always @(posedge we_n) if ($realtime > 3000 && $realtime - low < 45) $display("EARLY %m.short_write %0.1f", 45 - ($realtime - low));
  always @(posedge we_n) if (!ce_n && ce) m[a] <= d;
endmodule
