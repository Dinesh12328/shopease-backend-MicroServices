package com.shopease.user;

import com.shopease.user.domain.UserAccount;
import com.shopease.user.domain.UserRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class UserServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(UserServiceApplication.class, args);
    }

    @Bean
    CommandLineRunner seedUser(UserRepository repository) {
        return args -> {
            if (repository.count() == 0) {
                repository.save(new UserAccount("Demo User", "demo@shopease.local"));
            }
        };
    }
}
