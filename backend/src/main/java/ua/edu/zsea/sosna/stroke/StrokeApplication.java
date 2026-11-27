package ua.edu.zsea.sosna.stroke;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableScheduling;

import ua.edu.zsea.sosna.stroke.config.PrivacyProperties;


@SpringBootApplication
@EnableScheduling
@EnableConfigurationProperties(PrivacyProperties.class)
public class StrokeApplication {

    public static void main(final String[] args) {
        SpringApplication.run(StrokeApplication.class, args);
    }

}
