// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Test helpers to produce the exact tag2 strings the attester writes.
library Strings {
    bytes16 private constant HEX = "0123456789abcdef";

    function toHexString(address a) internal pure returns (string memory) {
        bytes memory out = new bytes(42);
        out[0] = "0";
        out[1] = "x";
        uint160 v = uint160(a);
        for (uint256 i = 41; i > 1; i--) {
            out[i] = HEX[v & 0xf];
            v >>= 4;
        }
        return string(out);
    }

    /// @dev EIP-55 checksum casing, to prove the parser is case-insensitive.
    function toChecksumHexString(address a) internal pure returns (string memory) {
        bytes memory lower = bytes(toHexString(a));
        bytes32 h = keccak256(abi.encodePacked(_slice(lower, 2)));
        for (uint256 i = 2; i < 42; i++) {
            uint8 c = uint8(lower[i]);
            uint8 nibble = uint8(h[(i - 2) / 2]) >> (((i - 2) % 2 == 0) ? 4 : 0) & 0x0f;
            if (c >= 97 && nibble >= 8) lower[i] = bytes1(c - 32);
        }
        return string(lower);
    }

    function _slice(bytes memory b, uint256 from) private pure returns (bytes memory r) {
        r = new bytes(b.length - from);
        for (uint256 i = 0; i < r.length; i++) {
            r[i] = b[i + from];
        }
    }
}
