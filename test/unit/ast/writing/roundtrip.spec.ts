import expect from "expect";
import {
    ASTKind,
    ASTReader,
    ASTWriter,
    DefaultASTWriterMapping,
    Literal,
    LiteralKind,
    Mapping,
    PrettyFormatter,
    SourceUnit,
    compileSourceString,
    detectCompileErrors,
    stringToBytes
} from "../../../../src";

const VERSION = "0.8.25";

function read(data: any, name: string, source: string): SourceUnit {
    const reader = new ASTReader();
    const units = reader.read(data, ASTKind.Modern, new Map([[name, stringToBytes(source)]]));

    expect(units).toHaveLength(1);

    return units[0];
}

async function roundTrip(
    decl: string
): Promise<{ written: string; first: SourceUnit; second: SourceUnit; abi: any[] }> {
    const src = `pragma solidity ^0.8.25;\ncontract L {\n    ${decl}\n}\n`;
    const result = await compileSourceString("L.sol", src, VERSION);

    expect(detectCompileErrors(result.data)).toHaveLength(0);

    const first = read(result.data, "L.sol", src);
    const writer = new ASTWriter(
        DefaultASTWriterMapping,
        new PrettyFormatter(4, 0),
        result.compilerVersion!
    );
    const written = writer.write(first);

    const result2 = await compileSourceString("L2.sol", written, VERSION);
    expect(detectCompileErrors(result2.data)).toHaveLength(0);

    return {
        written,
        first,
        second: read(result2.data, "L2.sol", written),
        abi: abiOf(result2.data, "L2.sol")
    };
}

function literals(unit: SourceUnit): Literal[] {
    const result: Literal[] = [];
    unit.walk((node) => {
        if (node instanceof Literal) {
            result.push(node);
        }
    });

    return result;
}

function mappings(unit: SourceUnit): Mapping[] {
    const result: Mapping[] = [];
    unit.walk((node) => {
        if (node instanceof Mapping) {
            result.push(node);
        }
    });

    return result;
}

function abiOf(data: any, file: string): any[] {
    return data.contracts[file].L.abi;
}

describe("ASTWriter round-trip", () => {
    const literalDecls = [
        `string constant A = "bs\\x08 ff\\x0c";`,
        `string constant A = "del\\x7f";`,
        `string constant A = "e\\u00e9";`,
        `string constant A = unicode"<text x=\\"10\\">\\u2713</text>";`,
        `string constant A = unicode"q\\" bs\\\\ nl\\n \\u00e9";`,
        `string constant A = 'a\\tb\\rc';`,
        `string constant A = "sp \\u00e9\\u2713";`
    ];

    for (const decl of literalDecls) {
        it(`keeps the value of ${decl}`, async () => {
            const { written, first, second } = await roundTrip(decl);

            const before = literals(first);
            const after = literals(second);

            expect(after).toHaveLength(1);
            expect(after[0].kind).toEqual(before[0].kind);
            expect(after[0].value).toEqual(before[0].value);
            expect(after[0].hexValue).toEqual(before[0].hexValue);

            // Plain string literals stay in printable ASCII; unicode literals may keep non-ASCII text.
            if (before[0].kind === LiteralKind.String) {
                expect(written).toMatch(/^[\x20-\x7e\n]*$/);
            }
        });
    }

    it("keeps named mapping key and value parameters", async () => {
        const decl = `mapping(address user => mapping(uint256 tokenId => bool approved)) public m;`;
        const { written, first, second, abi } = await roundTrip(decl);

        const before = mappings(first);
        const after = mappings(second);

        expect(before.map((m) => [m.keyName, m.valueName])).toEqual([
            ["user", undefined],
            ["tokenId", "approved"]
        ]);
        expect(after.map((m) => [m.keyName, m.valueName])).toEqual([
            ["user", undefined],
            ["tokenId", "approved"]
        ]);
        expect(written).toContain(
            "mapping(address user => mapping(uint256 tokenId => bool approved))"
        );
        expect(abi[0].inputs.map((i: any) => i.name)).toEqual(["user", "tokenId"]);
    });

    it("keeps unnamed mappings unchanged", async () => {
        const decl = `mapping(address => uint256) public plain;`;
        const { written, second } = await roundTrip(decl);

        expect(written).toContain("mapping(address => uint256)");
        expect(mappings(second).map((m) => [m.keyName, m.valueName])).toEqual([
            [undefined, undefined]
        ]);
    });
});
