// Runs the CPU with a 64K-word memory and writes one line per instruction with its 6 memory
// accesses: fetch, a, fetch, b, write, data, fetch. 0xFF00-0xFF08 are read-only, and the
// frame number and joystick change every `period` instructions, as given in `buttons`.
`timescale 1ns/1ps
module tb;
    reg clk = 0, rst = 1;
    reg  [15:0] rdata;
    wire [15:0] addr, wdata;
    wire        we;
    reg  [15:0] mem [0:65535];
    reg  [7:0]  buttons [0:4095];
    reg  [15:0] bus [0:5];
    reg  [1023:0] image_file, buttons_file, log_file;
    integer count, period, n, step, frame, i, log;

    subleq cpu (.clk(clk), .rst(rst), .rdata(rdata), .addr(addr), .wdata(wdata), .we(we));

    always #1 clk = !clk;
    always @(posedge clk) begin
        rdata <= mem[addr];
        if (we && !(addr >= 16'hff00 && addr <= 16'hff08)) mem[addr] <= wdata;
    end

    // A new frame: its number and buttons change between two instructions
    task new_frame;
        begin
            mem[16'hff00] = mem[16'hff00] + 1;
            for (i = 0; i < 8; i = i + 1) mem[16'hff01 + i] = buttons[frame][i];
            frame = frame + 1;
        end
    endtask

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
        rst = 0;
        for (n = 0; n < count; n = n + 1) begin
            if (n % period == 0) new_frame;
            for (step = 0; step < 6; step = step + 1) begin
                #0.5 bus[step] = addr;
                if (we !== (step == 4)) begin
                    $display("write enable is %b in cycle %0d of instruction %0d", we, step, n);
                    $fatal;
                end
                if (step == 4)
                    $fwrite(log, "%h %h %h %h %h %h ", bus[0], bus[1], bus[2], bus[3], bus[4], wdata);
                if (step == 5) $fwrite(log, "%h\n", bus[5]);
                @(negedge clk);
            end
        end
        $fclose(log);
        $finish;
    end
endmodule
