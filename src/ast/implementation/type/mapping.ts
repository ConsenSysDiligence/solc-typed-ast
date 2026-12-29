import { ASTNode } from "../../ast_node";
import { TypeName } from "./type_name";

export class Mapping extends TypeName {
    /**
     * A mapping key type: any built-in **value** type,
     * including `bytes`, `string`, contract and enum types.
     */
    vKeyType: TypeName;

    /**
     * A mapping value type.
     */
    vValueType: TypeName;

    /**
     * Optional name of the mapping key parameter (Solidity >= 0.8.18).
     */
    keyName?: string;

    /**
     * Optional name of the mapping value parameter (Solidity >= 0.8.18).
     */
    valueName?: string;

    constructor(
        id: number,
        src: string,
        typeString: string,
        typeIdentifier: string | undefined,
        keyType: TypeName,
        valueType: TypeName,
        raw?: any,
        keyName?: string,
        valueName?: string
    ) {
        super(id, src, typeString, typeIdentifier, raw);

        this.vKeyType = keyType;
        this.vValueType = valueType;
        this.keyName = keyName;
        this.valueName = valueName;

        this.acceptChildren();
    }

    get children(): readonly ASTNode[] {
        return this.pickNodes(this.vKeyType, this.vValueType);
    }
}
