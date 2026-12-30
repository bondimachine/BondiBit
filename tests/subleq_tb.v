// Runs the CPU with an asynchronous 128 KB memory. Checks the address and enables in each
// of the 54 cycles of an instruction, and writes one line per instruction with its 6 memory
// accesses, in words: fetch, a, fetch, b, write, data, fetch. The words 0xFF00-0xFF08 and
// the ROM, below 0x4000, are read-only, and the frame number and joystick change every `period` instructions, as given in
// `buttons`.
`timescale 1ns/1ps
module tb;
    reg clk = 0, rst_n = 0;
    wire [16:0] addr;
    wire [7:0]  data_out;
    wire        ram_oe_n, ram_we_n;
    reg  [7:0]  mem [0:131071];
    reg  [7:0]  buttons [0:4095];
    reg  [15:0] bus [0:5];
    reg  [15:0] data;
    reg  [1023:0] image_file, buttons_file, log_file;
    integer count, period, n, step, access, start, frame, i, log;
    reg     half;

    // Without output enable the RAM gives nothing usable. It writes when write enable rises.
    wire [7:0] data_in = ram_oe_n ? 8'hxx : mem[addr];
    subleq cpu (.clk(clk), .rst_n(rst_n), .data_in(data_in), .data_out(data_out), .addr(addr),
                .ram_oe_n(ram_oe_n), .ram_we_n(ram_we_n));

    always #1 clk = !clk;
    always @(posedge ram_we_n)
        if (rst_n && addr[16:15] != 0 && !(addr[16:1] >= 16'hff00 && addr[16:1] <= 16'hff08)) mem[addr] <= data_out;

    initial begin
        i = $value$plusargs("image=%s", image_file);
        i = $value$plusargs("buttons=%s", buttons_file);
        i = $value$plusargs("log=%s", log_file);
        i = $value$plusargs("count=%d", count);
        i = $value$plusargs("period=%d", period);
        $readmemh(image_file, mem);
        $readmemh(buttons_file, buttons);
        log = $fopen(log_file, "w");
        frame = 0;
        repeat (3) @(negedge clk);
        rst_n = 1;
        for (n = 0; n < count; n = n + 1) begin
            // A new frame: its number and buttons change between two instructions
            if (n % period == 0) begin
                {mem[17'h1fe01], mem[17'h1fe00]} = {mem[17'h1fe01], mem[17'h1fe00]} + 16'd1;
                for (i = 0; i < 8; i = i + 1)
                    {mem[17'h1fe03 + 2 * i], mem[17'h1fe02 + 2 * i]} = {15'd0, buttons[frame][i]};
                frame = frame + 1;
            end
            for (step = 0; step < 54; step = step + 1) begin
                #0.5;
                // Accesses take 2, 16, 2, 16, 2 and 16 cycles
                access = step / 18 * 2 + (step % 18 >= 2);
                start  = step / 18 * 18 + (step % 18 >= 2 ? 2 : 0);
                half   = access % 2 ? step - start >= 8 : step - start;
                if (step == start) bus[access] = addr[16:1];
                if (ram_we_n !== (access != 4) || ram_oe_n !== (access == 4) || addr !== {bus[access], half}) begin
                    $display("wrong address or enables in cycle %0d of instruction %0d", step, n);
                    $fatal;
                end
                if (access == 4) data = {data_out, data[15:8]};
                @(negedge clk);
            end
            $fwrite(log, "%h %h %h %h %h %h %h\n", bus[0], bus[1], bus[2], bus[3], bus[4], data, bus[5]);
        end
        $fclose(log);
        $finish;
    end
endmodule
