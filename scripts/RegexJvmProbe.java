import java.util.regex.Pattern;
import java.util.regex.PatternSyntaxException;

public final class RegexJvmProbe {
    private static final String[] SUPPORTED = {
        "\\d+",
        "\\p{L}+",
        "\\p{N}+",
        "\\p{IsHan}+",
        "\\p{sc=Han}+",
        "\\p{InCJK_Unified_Ideographs}+",
        "\\p{IsLatin}+",
        "(?i)hello",
        "(?s)a.*b",
        "(?m)^foo$",
        "(?<=foo)bar",
        "(?<word>\\w+)\\k<word>",
        "(\\w+)\\1",
        "[a-z&&[^aeiou]]+",
        "\\h+\\R\\v*",
        "\\Q[a-z]+\\E",
        "a++",
        "(?>ab|a)b",
        "\\b猫\\b",
        "\\Afoo\\z",
        "\\Gfoo",
        "\\cA",
        "\\N{LATIN CAPITAL LETTER A}",
        "(?x)a # comment\n b",
        "\\X"
    };

    public static void main(String[] args) {
        int passed = 0;
        for (String regex : SUPPORTED) {
            try {
                Pattern.compile(regex);
                System.out.println("JVM_REGEX_PASS " + regex);
                passed++;
            } catch (PatternSyntaxException error) {
                System.out.println("JVM_REGEX_FAIL " + regex + " " + error.getDescription());
            }
        }
        System.out.println("JVM_REGEX_SUMMARY " + passed + "/" + SUPPORTED.length);
        if (passed != SUPPORTED.length) {
            System.exit(1);
        }

        for (String regex : new String[] {"[", "\\p{DefinitelyNotAProperty}"}) {
            try {
                Pattern.compile(regex);
                throw new IllegalStateException("Invalid regex unexpectedly accepted: " + regex);
            } catch (PatternSyntaxException expected) {
                System.out.println("JVM_INVALID_REGEX_REJECTED " + regex);
            }
        }
    }
}
