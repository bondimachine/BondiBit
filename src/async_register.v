// A register whose set and clear do not wait for the clock, which Spade cannot describe.
module async_register #(parameter N = 1) (
    input              clk, set_n, clear_n,
    input      [N-1:0] d,
    output reg [N-1:0] q
);
    always @(posedge clk or negedge set_n or negedge clear_n)
        if (!clear_n)    q <= 0;
        else if (!set_n) q <= ~0;
        else             q <= d;
endmodule
