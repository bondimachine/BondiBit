// Runs the whole board until the CPU reaches the word `stop`, and then records one frame.
`timescale 1ns/100ps
module tb;
  reg master = 0, power_n = 0, rst_n = 0;
  real half; integer stop, limit, log, i, c, starts = 0, flips = 0;
  board u(master, power_n, rst_n, 1'b1, 1'b0, 1'b0, 1'b0, 1'b0, 1'b0, 1'b1,   // A and RIGHT are down
    1'b0, 1'b1, 1'b0, 1'b1, 1'b0, 1'b0, 1'b0);   // and B and UP of player 2
  wire wave = u.WAVE;
  real rise = 0, burst = 0, reference = 0;
  wire [15:0] word = {u.A16, u.A15, u.A14, u.A13, u.A12, u.A11, u.A10, u.A9, u.A8, u.A7, u.A6, u.A5, u.A4, u.A3, u.A2, u.A1};
  wire fetch = {u.STEP2, u.STEP1, u.SERIAL, u.A0} == 4'b0100;   // the first cycle of an instruction
  always #(half) master = !master;
  always @(u.FRAME) starts = starts + 1;
  always @(u.SOUND) flips = flips + 1;
  always @(posedge wave) rise = $realtime;
  always @(posedge u.BURST) reference = $realtime - burst;   // how late the burst is
  always @(posedge u.R0) burst = $realtime;
  initial begin
    i = $value$plusargs("half=%f", half); i = $value$plusargs("stop=%d", stop); i = $value$plusargs("limit=%d", limit);
    $readmemh("rom.hex", u.ROM.m); $readmemh("ram.hex", u.RAM.m);
    #200 power_n = 1; repeat (48) @(posedge master); #3 rst_n = 1;
    for (i = 0; i < limit && !(fetch && word === stop[15:0]); i = i + 1) begin @(negedge u.CLK); #(half * 3.8); end
    log = $fopen("log.txt", "w");
    $fwrite(log, "%0d\n", i);
    $writememh("ram.out", u.RAM.m);
    @(posedge u.BELOW); repeat (4) @(posedge u.R0); starts = 0; flips = 0;
    // Each pixel clock of a frame: color, sync, time of the burst, and blank
    for (i = 0; i < 456 * 262; i = i + 1) begin
      @(u.R2); #(half * 1.5);
      $fwrite(log, "%h%b%b%b\n", {u.P3, u.P2, u.P1, u.P0}, u.CSYNC_N, !(u.H8 & !u.H7 & u.H6 & u.H5), u.BLANK); end
    $fwrite(log, "%0d\n%0d\n", starts, flips);
    // The wave of each color, in twelfths of a wave ahead of the ring, or its level
    for (c = 0; c < 8; c = c + 1) begin
      force u.P0 = c[0]; force u.P1 = c[1]; force u.P2 = c[2];
      #1000 @(posedge u.R0) #(half * 11);
      if ($realtime - rise > half * 14) $fwrite(log, "%b\n", wave);
      else $fwrite(log, "%0.2f\n", (burst + reference - rise) / half);
    end
    $fclose(log); $finish;
  end
endmodule
