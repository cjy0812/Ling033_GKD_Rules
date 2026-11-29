import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.regex.Pattern;
import java.util.regex.PatternSyntaxException;

public final class RegexJvmMatchProbe {
    private static String decode(String value) {
        return new String(Base64.getDecoder().decode(value), StandardCharsets.UTF_8);
    }
    private static String encode(String value) {
        return Base64.getEncoder().encodeToString(value.getBytes(StandardCharsets.UTF_8));
    }
    public static void main(String[] args) throws Exception {
        int count = 0;
        for (String line : Files.readAllLines(Path.of(args[0]), StandardCharsets.UTF_8)) {
            if (line.isBlank()) continue;
            String[] fields = line.split("\\t", -1);
            String name = decode(fields[0]);
            String regex = decode(fields[1]);
            String input = decode(fields[2]);
            String expected = decode(fields[3]);
            boolean actual;
            try {
                actual = Pattern.compile(regex).matcher(input).find();
            } catch (PatternSyntaxException error) {
                System.err.println("JVM_COMPILE_FAILURE " + name + " " + regex + " " + error.getDescription());
                System.exit(2);
                return;
            }
            System.out.println(encode(name) + "\\t" + encode(regex) + "\\t" + encode(input)
                + "\\t" + encode(expected) + "\\t" + encode(Boolean.toString(actual)));
            count++;
        }
        System.err.println("JVM_MATCH_CASES " + count);
    }
}
