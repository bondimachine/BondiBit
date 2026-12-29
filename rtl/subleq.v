// One-instruction CPU: mem[b] -= mem[a]; if the result is <= 0, jump to c.
// 12-bit words and addresses, a single one-port memory, 6 cycles per instruction.
// Untested sketch: the emulated machine is 16 bits wide.
module subleq (
    input             clk, rst,
    output reg [11:0] addr,
    output            we,
    output     [11:0] wdata,
    input      [11:0] rdata        // registered RAM output
);
    reg [11:0] pc, t, mar;
    reg        leq;
    reg [2:0]  s;

    wire [11:0] diff = rdata - t;
    wire [11:0] inc  = pc + 12'd1;
    wire [11:0] next = leq ? rdata : inc;

    assign wdata = diff;
    assign we    = !rst && s == 3'd4;

    always @*
        case (s)
            3'd1, 3'd3: addr = rdata;   // read mem[a] / mem[b]
            3'd4:       addr = mar;     // write mem[b]
            3'd6:       addr = next;    // next instruction
            default:    addr = pc;      // read an operand
        endcase

    always @(posedge clk)
        if (rst) begin
            pc <= 0; s <= 0; t <= 0; mar <= 0; leq <= 0;
        end else begin
            s <= s == 3'd6 ? 3'd1 : s + 3'd1;
            case (s)
                3'd1: pc <= inc;
                3'd2: t <= rdata;
                3'd3: begin mar <= rdata; pc <= inc; end
                3'd4: leq <= diff[11] || diff == 12'd0;
                3'd6: pc <= next;
                default: ;
            endcase
        end
endmodule
